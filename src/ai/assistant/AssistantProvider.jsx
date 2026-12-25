import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTransactions } from '../../context/TransactionContext';
import { useTheme } from '../../context/ThemeContext';
import { setHideBalance } from '../../hooks/useHideBalance';
import { chatCompletion } from '../client';
import { compressImage, makeThumbnail } from '../image';
import { buildTools, TOOL_KIND } from '../agent/tools';
import { buildSystemPrompt } from '../agent/prompt';
import { createExecutor } from '../agent/executor';
import {
  AssistantContext,
  newItemId,
  toolMessage,
  stripImages,
  UNSENT_PHOTO_NOTE,
  repairApi,
  trimApi,
  loadChat,
  saveChat,
  clearChat,
} from './assistantStore';

const MAX_STEPS = 6;

/**
 * Menjalankan percakapan asisten di tingkat aplikasi (bukan di halaman chat), supaya
 * percakapan tidak terputus saat asisten membuka halaman lain.
 *
 * items = linimasa untuk UI: user | assistant | event | action | error
 * apiRef = riwayat pesan format API (tanpa system prompt)
 */
const AssistantProvider = ({ children }) => {
  const { transactions, wallets, budgets, recurring, goals, filter, dispatch, getLatestState } = useTransactions();
  const { setTheme } = useTheme();
  const navigate = useNavigate();

  const [initial] = useState(loadChat);
  const [items, setItems] = useState(initial.items);
  const [busy, setBusy] = useState(false);
  const [apiVersion, setApiVersion] = useState(0);

  const apiRef = useRef(initial.api);
  const pendingRef = useRef(null); // { itemId, toolMessages, writes }
  const undoRef = useRef(new Map()); // itemId → fungsi urungkan
  const notesRef = useRef([]); // catatan untuk AI di pesan berikutnya (mis. aksi diurungkan)
  const abortRef = useRef(null);

  // Data terbaru untuk executor (dibaca setelah await, jadi lewat ref)
  const stateRef = useRef({ transactions, wallets, budgets, recurring, goals, filter });
  stateRef.current = { transactions, wallets, budgets, recurring, goals, filter };

  const executor = useMemo(
    () =>
      createExecutor({
        getState: () => stateRef.current,
        getLatest: getLatestState,
        dispatch,
        navigate,
        setTheme,
        setHideBalance,
      }),
    [dispatch, getLatestState, navigate, setTheme]
  );
  const executorRef = useRef(executor);
  useEffect(() => {
    executorRef.current = executor;
  }, [executor]);

  useEffect(() => {
    saveChat(items, apiRef.current);
  }, [items, apiVersion]);

  const pushItem = useCallback((item) => {
    const id = item.id || newItemId();
    setItems((prev) => [...prev, { ...item, id }]);
    return id;
  }, []);

  const updateItem = useCallback((id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const appendApi = useCallback((...messages) => {
    apiRef.current = [...apiRef.current, ...messages];
    setApiVersion((v) => v + 1);
  }, []);

  // Satu putaran: panggil AI, jalankan tools baca/atur, berhenti bila perlu persetujuan.
  // controller boleh diberikan oleh send() yang sudah menandai "sibuk" sejak foto dikompres.
  const runLoop = useCallback(async (given) => {
    const controller = given || new AbortController();
    abortRef.current = controller;
    setBusy(true);
    let imagesRead = false; // foto baru dianggap terkirim setelah AI benar-benar menjawab
    try {
      for (let step = 0; step < MAX_STEPS; step += 1) {
        const currentWallets = stateRef.current.wallets;
        const { message } = await chatCompletion({
          messages: [{ role: 'system', content: buildSystemPrompt(currentWallets) }, ...apiRef.current],
          tools: buildTools(currentWallets),
          reasoningEffort: 'low',
          signal: controller.signal,
          timeoutMs: 60_000, // proxy berhenti di 55 dtk dan mengirim galat yang jelas
        });
        // Dihentikan tepat saat jawaban tiba: jangan diproses
        if (controller.signal.aborted) throw Object.assign(new Error('Dibatalkan.'), { code: 'aborted' });

        const toolCalls = (Array.isArray(message.tool_calls) ? message.tool_calls : []).filter(
          (tc) => tc?.id && tc.function?.name
        );
        const text = String(message.content || '').trim();

        // Jawaban kosong (tanpa teks & tanpa aksi): tampilkan galat yang bisa dicoba lagi,
        // jangan simpan pesan kosong ke riwayat
        if (!text && !toolCalls.length) {
          pushItem({ role: 'error', text: 'AI tidak memberi jawaban. Coba lagi.' });
          return;
        }
        imagesRead = true; // AI benar-benar menjawab: foto sudah terbaca

        appendApi({
          role: 'assistant',
          content: message.content || '',
          ...(toolCalls.length
            ? {
                tool_calls: toolCalls.map((tc) => ({
                  id: tc.id,
                  type: 'function',
                  function: { name: tc.function.name, arguments: tc.function.arguments || '{}' },
                })),
              }
            : {}),
        });
        if (text) pushItem({ role: 'assistant', text });
        if (!toolCalls.length) return;

        const toolMessages = [];
        const writes = [];
        for (const tc of toolCalls) {
          const name = tc.function.name;
          let args;
          try {
            args = JSON.parse(tc.function.arguments || '{}') || {};
          } catch {
            toolMessages.push(toolMessage(tc.id, { ok: false, error: 'Argumen tool bukan JSON yang valid.' }));
            continue;
          }
          const kind = TOOL_KIND[name];
          if (!kind) {
            toolMessages.push(toolMessage(tc.id, { ok: false, error: `Tool ${name} tidak tersedia.` }));
            continue;
          }
          try {
            if (kind === 'write') {
              const prepared = executorRef.current.prepare(name, args);
              if (prepared.ok) writes.push({ id: tc.id, prepared });
              else toolMessages.push(toolMessage(tc.id, { ok: false, error: prepared.error }));
            } else {
              const { event, icon, ...result } = executorRef.current.run(name, args);
              toolMessages.push(toolMessage(tc.id, result));
              if (event) pushItem({ role: 'event', text: event, icon });
            }
          } catch (error) {
            toolMessages.push(toolMessage(tc.id, { ok: false, error: String(error?.message || error) }));
          }
        }

        if (writes.length) {
          const itemId = pushItem({
            role: 'action',
            status: 'pending',
            danger: writes.some((w) => w.prepared.danger),
            groups: writes.map((w) => ({ title: w.prepared.title, icon: w.prepared.icon, lines: w.prepared.lines })),
          });
          pendingRef.current = { itemId, toolMessages, writes };
          return; // menunggu persetujuan pengguna
        }

        appendApi(...toolMessages);
      }
      pushItem({
        role: 'assistant',
        text: 'Permintaan ini butuh terlalu banyak langkah. Coba pecah menjadi permintaan yang lebih sederhana.',
      });
    } catch (error) {
      if (error?.code !== 'aborted') pushItem({ role: 'error', text: error?.message || 'Terjadi kesalahan.' });
      // Foto terlalu besar tidak akan pernah lolos: jangan dikirim ulang
      if (error?.code === 'too_large') apiRef.current = stripImages(apiRef.current, UNSENT_PHOTO_NOTE);
      else if (!controller.silent) pushItem({ role: 'notice', text: 'Dihentikan.' });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
      // Foto yang belum terbaca AI tetap disimpan di memori, supaya "Coba lagi" mengirimnya ulang
      if (imagesRead) apiRef.current = stripImages(apiRef.current);
      setApiVersion((v) => v + 1);
    }
  }, [appendApi, pushItem]);

  const closePending = useCallback(
    (approve) => {
      const pending = pendingRef.current;
      pendingRef.current = null;
      const results = [];
      const undos = [];
      let failed = 0;
      pending.writes.forEach((w) => {
        if (!approve) {
          results.push(toolMessage(w.id, { ok: false, cancelled: true, message: 'Dibatalkan oleh pengguna.' }));
          return;
        }
        try {
          const { result, undo } = w.prepared.apply();
          results.push(toolMessage(w.id, { ...result, message: 'Sudah disetujui pengguna dan sudah tersimpan.' }));
          undos.push(undo);
        } catch (error) {
          failed += 1;
          results.push(toolMessage(w.id, { ok: false, error: String(error?.message || error) }));
        }
      });
      if (undos.length) undoRef.current.set(pending.itemId, undos);
      updateItem(pending.itemId, { status: approve ? (failed ? 'failed' : 'done') : 'cancelled' });
      appendApi(...pending.toolMessages, ...results);
    },
    [appendApi, updateItem]
  );

  const confirm = useCallback(
    async (itemId) => {
      if (!pendingRef.current || pendingRef.current.itemId !== itemId || abortRef.current) return;
      closePending(true);
      await runLoop(); // AI merangkum hasilnya
    },
    [closePending, runLoop]
  );

  const cancel = useCallback(
    (itemId) => {
      if (!pendingRef.current || pendingRef.current.itemId !== itemId || abortRef.current) return;
      closePending(false);
      const reply = 'Baik, perubahan tidak jadi dibuat.';
      appendApi({ role: 'assistant', content: reply });
      pushItem({ role: 'assistant', text: reply });
    },
    [appendApi, closePending, pushItem]
  );

  const undo = useCallback(
    (itemId) => {
      const undos = undoRef.current.get(itemId);
      if (!undos) return;
      undoRef.current.delete(itemId);
      // Tiap fungsi urungkan mengembalikan jumlah perubahan yang benar-benar dikembalikan
      // (0 bila datanya sudah diubah lagi oleh pengguna/aksi lain sesudahnya)
      let restored = 0;
      [...undos].reverse().forEach((fn) => {
        try {
          restored += Number(fn()) || 0;
        } catch (error) {
          console.error(error);
        }
      });
      if (!restored) {
        updateItem(itemId, { status: 'stale' });
        return;
      }
      updateItem(itemId, { status: 'undone' });
      notesRef.current.push('Pengguna mengurungkan perubahan yang kamu buat sebelumnya; data sudah kembali seperti semula.');
    },
    [updateItem]
  );

  /**
   * Kirim pesan. Selesai (resolve) begitu pesan masuk antrean — tidak menunggu jawaban AI.
   * @returns {Promise<boolean>} false bila tidak terkirim (sedang sibuk, kosong, atau foto gagal dibuka)
   */
  const send = useCallback(
    async ({ text = '', file = null } = {}) => {
      const clean = String(text).trim();
      if ((!clean && !file) || abortRef.current) return false;

      // Langsung tandai sibuk (juga selama foto dikompres), supaya pesan kedua tidak menjalankan
      // percakapan kedua secara bersamaan, dan tombol Stop sudah berfungsi
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      const release = () => {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setBusy(false);
        }
      };

      let content = clean;
      let thumb = null;
      if (file) {
        try {
          const { dataUrl } = await compressImage(file);
          thumb = await makeThumbnail(file);
          content = [
            { type: 'text', text: clean || 'Catat transaksi dari foto struk ini.' },
            { type: 'image_url', image_url: { url: dataUrl } },
          ];
        } catch (error) {
          release();
          pushItem({ role: 'error', text: error?.message || 'Foto tidak bisa dibuka.', retry: false });
          return false;
        }
        if (controller.signal.aborted) {
          release();
          return false;
        }
      }

      // Kartu yang belum dijawab dianggap tidak disetujui
      if (pendingRef.current) {
        const { itemId, toolMessages, writes } = pendingRef.current;
        pendingRef.current = null;
        updateItem(itemId, { status: 'cancelled' });
        appendApi(
          ...toolMessages,
          ...writes.map((w) => toolMessage(w.id, { ok: false, cancelled: true, message: 'Pengguna melanjutkan tanpa menyetujui.' }))
        );
      }

      const notes = notesRef.current.splice(0);
      if (notes.length) {
        const prefix = `(Catatan aplikasi: ${notes.join(' ')})\n`;
        content = typeof content === 'string'
          ? prefix + content
          : content.map((p) => (p.type === 'text' ? { ...p, text: prefix + p.text } : p));
      }

      pushItem({ role: 'user', text: clean || 'Foto struk', thumb });
      // Foto lama yang belum sempat terbaca tidak ikut dikirim lagi bersama pesan baru
      // (hanya pesan terakhir yang boleh membawa foto, untuk "Coba lagi")
      apiRef.current = repairApi(trimApi(stripImages(apiRef.current, UNSENT_PHOTO_NOTE)));
      appendApi({ role: 'user', content });
      runLoop(controller);
      return true;
    },
    [appendApi, pushItem, runLoop, updateItem]
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // Ulangi permintaan terakhir setelah error (riwayat sudah berisi pesan pengguna)
  const retry = useCallback(() => {
    if (abortRef.current || pendingRef.current) return;
    const last = apiRef.current[apiRef.current.length - 1];
    if (!last || last.role === 'assistant') return;
    runLoop();
  }, [runLoop]);

  const reset = useCallback(() => {
    // Dihentikan diam-diam (tanpa catatan "Dihentikan" di chat baru)
    if (abortRef.current) {
      abortRef.current.silent = true;
      abortRef.current.abort();
    }
    abortRef.current = null;
    setBusy(false);
    pendingRef.current = null;
    undoRef.current.clear();
    notesRef.current = [];
    apiRef.current = [];
    setItems([]);
    setApiVersion((v) => v + 1);
    clearChat();
  }, []);

  const value = useMemo(
    () => ({
      items,
      busy,
      send,
      confirm,
      cancel,
      undo,
      canUndo: (itemId) => undoRef.current.has(itemId),
      stop,
      retry,
      reset,
    }),
    [items, busy, send, confirm, cancel, undo, stop, retry, reset]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
};

export default AssistantProvider;
