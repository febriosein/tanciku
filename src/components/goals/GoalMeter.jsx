import React from 'react';

const GoalMeter = ({ progress }) => (
  <span className={`goal-meter ${progress.done ? 'goal-meter--done' : ''}`} role="img" aria-label={`${progress.percent}% terkumpul`}>
    <span className="goal-meter__fill" style={{ width: `${progress.percent}%` }} />
  </span>
);

export default GoalMeter;
