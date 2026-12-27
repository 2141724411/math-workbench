import { store } from '../store';

export function SubjectTabs({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const subjects = store.bundles.core.subjects || [
    { id: 'calculus', name: '高等数学', short: '高数' },
    { id: 'linear', name: '线性代数', short: '线代' },
    { id: 'probability', name: '概率论与数理统计', short: '概率' }
  ];
  return (
    <div class="seg wrap-seg subject-tabs" aria-label="科目筛选">
      <button class={value === 'all' ? 'active' : ''} onClick={() => onChange('all')}>全部科目</button>
      {subjects.map(s => <button key={s.id} class={value === s.id ? 'active' : ''} onClick={() => onChange(s.id)}>{s.name}</button>)}
    </div>
  );
}
