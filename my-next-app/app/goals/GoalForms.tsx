import { useState, type FormEvent } from 'react';
import { goalProgress, isVnd, maxGoalAmount } from 'my-nest-project/goal-math';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { formatNumber, numberInputValue } from '@/lib/numbers';
import { getPlanningDate } from '@/lib/planning-date';
import type { Goal } from '@/lib/types';
import { categories, operations, plans, quantity, type Plan } from './presentation';

type FormProps = {
  busy: boolean;
  error: string;
  close: () => void;
  submit: (data: object) => void;
};
const input = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 6 });
const numeric = { className: 'control', min: 0.000001, max: maxGoalAmount, required: true };

export function GoalEditor({ goal, plan, year, busy, error, close, submit }: FormProps & { goal?: Goal; plan: Plan; year: number }) {
  const today = getPlanningDate();
  const [source, setSource] = useState(plan);
  const [period, setPeriod] = useState(goal?.period ?? 'yearly');
  const [start, setStart] = useState(goal?.startDate ?? (plan === 'added' && year === Number(today.slice(0, 4)) ? today : year + '-01-01'));
  const [deadline, setDeadline] = useState(goal?.deadline ?? year + '-12-31');
  const [category, setCategory] = useState(goal?.category ?? 'personal');
  const [unit, setUnit] = useState(goal?.unit ?? '');
  const [target, setTarget] = useState(goal ? input(goal.target) : '');
  const [steps, setSteps] = useState((goal?.milestones ?? []).map(step => ({ name: step.name, target: input(step.target) })));
  const [problem, setProblem] = useState('');
  const limit = numberInputValue(target);
  const currency = isVnd(unit);

  function changePeriod(value: string, date: string) {
    setPeriod(value);
    if (!date) return;
    const [y, m] = date.split('-').map(Number);
    setDeadline(value === 'monthly' ? new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) : y + '-12-31');
  }

  function split() {
    const round = (value: number) => currency ? Math.round(value) : Math.round(value * 1e6) / 1e6;
    const labels = period === 'yearly' ? 'Quý ' : 'Tuần ';
    setSteps([1, 2, 3, 4].map(i => ({ name: labels + i, target: input(round(limit * i / 4)) })));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const status = form.get('status');
    const milestones = steps.map(step => ({ name: step.name.trim(), target: numberInputValue(step.target) }));
    if (!name || !unit.trim()) return setProblem('Hãy nhập tên mục tiêu và đơn vị.');
    if (milestones.some((step, i) => !step.name || step.target <= (milestones[i - 1]?.target ?? 0) || step.target > limit)) {
      return setProblem('Đặt tên cho từng mốc và nhập chỉ tiêu lũy kế tăng dần, tối đa bằng mục tiêu.');
    }
    if ((status === 'completed' || (goal && goalProgress({ ...goal, unit, target: limit }).reached)) &&
      !window.confirm('Mục tiêu sẽ được khóa sau khi lưu. Xác nhận hoàn thành?')) return;
    setProblem('');
    submit({ name, plan: source, category, period, target: limit, unit: unit.trim(), startDate: start, deadline,
      description: form.get('description'), priority: form.get('priority'), status, milestones });
  }

  return (
    <Modal wide title={goal ? 'Chỉnh sửa mục tiêu' : 'Thêm mục tiêu'} onClose={close}>
      <form className="form-grid goal-form" onSubmit={save}>
        <div className="segmented plan-switch" aria-label="Nhóm kế hoạch">
          {(['initial', 'added'] as const).map(id => <button key={id} type="button" aria-pressed={id === source}
            onClick={() => setSource(id)}>{plans[id]}</button>)}
        </div>
        <label className="field">Tên mục tiêu<input name="name" className="control" required maxLength={200}
          defaultValue={goal?.name} placeholder="Tiết kiệm mua nhà, đọc sách…" /></label>
        <div className="field-pair">
          <label className="field">Danh mục<select className="control" value={category} onChange={event => {
            const value = event.target.value;
            setCategory(value);
            if (value === 'finance' && !unit) setUnit('VNĐ');
          }}>{Object.entries(categories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label className="field">Kỳ kế hoạch<select className="control" value={period} onChange={event => changePeriod(event.target.value, start)}>
            <option value="yearly">Theo năm</option><option value="monthly">Theo tháng</option>
          </select></label>
          <label className="field">Chỉ tiêu<NumberInput {...numeric} decimal={!currency} value={target} onValueChange={setTarget} placeholder="0" /></label>
          <label className="field">Đơn vị<input className="control" value={unit} onChange={event => setUnit(event.target.value)}
            required list="goal-units" maxLength={30} placeholder="VNĐ, cuốn, km…" />
            <datalist id="goal-units">{['VNĐ', 'cuốn', 'giờ', 'km', 'lần', 'dự án', 'kg'].map(item => <option key={item}>{item}</option>)}</datalist>
          </label>
          <label className="field">Ngày bắt đầu<input type="date" className="control" required value={start}
            onChange={event => { setStart(event.target.value); if (period === 'monthly' || deadline < event.target.value) changePeriod(period, event.target.value); }} /></label>
          <label className="field">Hạn hoàn thành<input type="date" className="control" required min={start} value={deadline} onChange={event => setDeadline(event.target.value)} /></label>
        </div>
        <div className="step-builder">
          <div className="goal-line"><strong>Các mốc nhỏ</strong>
            {!steps.length && <button className="text-link" type="button" disabled={!(limit >= (currency ? 4 : 0.000004))}
              onClick={split}>Chia đều 4 mốc</button>}
          </div>
          <p>Nhập mức cần đạt lũy kế, ví dụ 5, 10, 15 cuốn.</p>
          {steps.map((step, index) => (
            <div key={index} className="step-input">
              <input className="control" aria-label={'Tên mốc ' + (index + 1)} placeholder={'Mốc ' + (index + 1)} required maxLength={100}
                value={step.name} onChange={e => setSteps(steps.map((s, i) => index === i ? { ...s, name: e.target.value } : s))} />
              <NumberInput {...numeric} decimal={!currency} aria-label={'Chỉ tiêu mốc ' + (index + 1)} value={step.target}
                placeholder={unit || 'Chỉ tiêu'} onValueChange={target => setSteps(steps.map((s, i) => index === i ? { ...s, target } : s))} />
              <button type="button" className="action icon quiet" aria-label={'Bỏ mốc ' + (index + 1)} onClick={() => setSteps(steps.filter((_, i) => i !== index))}>×</button>
            </div>
          ))}
          {steps.length < 24 && <button type="button" className="text-link" onClick={() => setSteps([...steps, { name: '', target: '' }])}>+ Thêm mốc</button>}
        </div>
        <div className="field-pair">
          <label className="field">Ưu tiên<select className="control" name="priority" defaultValue={goal?.priority ?? 'medium'}>
            <option value="low">Thấp</option><option value="medium">Vừa</option><option value="high">Cao</option>
          </select></label>
          <label className="field">Trạng thái<select className="control" name="status" defaultValue={goal?.status ?? 'active'}>
            <option value="active">Đang thực hiện</option><option value="paused">Tạm dừng</option><option value="completed">Hoàn thành</option>
          </select></label>
        </div>
        <label className="field">Mô tả<textarea className="control" rows={2} name="description" maxLength={2000} defaultValue={goal?.description} /></label>
        {(problem || error) && <p role="alert" className="status">{problem || error}</p>}
        <button className="action primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mục tiêu'}</button>
      </form>
    </Modal>
  );
}

export function EntryEditor({ goal, busy, error, close, submit }: FormProps & { goal: Goal }) {
  const [operation, setOperation] = useState<keyof typeof operations>('add');
  const [value, setValue] = useState('');
  const amount = numberInputValue(value);
  const factor = operation === 'multiply' || operation === 'divide';
  const before = goalProgress(goal);
  const valid = amount >= 0.000001 && amount <= maxGoalAmount;
  const after = valid ? goalProgress(goal, [...goal.entries, { operation, amount }]) : before;
  const overflow = Math.abs(after.total) > maxGoalAmount;
  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy || overflow) return;
    const data = new FormData(event.currentTarget);
    submit({ operation, amount, date: data.get('date'), note: data.get('note'), expectedTotal: before.total });
  }
  return (
    <Modal title="Ghi nhận tiến độ" onClose={close}>
      <form className="form-grid goal-form" onSubmit={record}>
        <div><strong className="goal-wrap">{goal.name}</strong><p className="muted">Hiện có {quantity(before.total, goal.unit)}</p></div>
        <div className="segmented math-options" aria-label="Phép tính">
          {(Object.keys(operations) as (keyof typeof operations)[]).map(op =>
            <button type="button" key={op} aria-pressed={op === operation}
              onClick={() => setOperation(op)}><b>{operations[op][0]}</b> {operations[op][1]}</button>)}
        </div>
        <label className="field">{factor ? 'Hệ số' : 'Giá trị (' + goal.unit + ')'}
          <NumberInput {...numeric} decimal={factor || !isVnd(goal.unit)} value={value} onValueChange={setValue} placeholder="0" />
        </label>
        <div className="calc-preview" aria-live="polite">
          <small>{formatNumber(before.total)} {operations[operation][0]} {valid ? formatNumber(amount) : '…'} =</small>
          {overflow ? <p role="alert">Kết quả vượt giới hạn.</p> : <>
            <div className="goal-line"><strong>{quantity(after.total, goal.unit)}</strong><b>{formatNumber(after.percent)}%</b></div>
            <progress className="goal-track" aria-label="Tiến độ sau ghi nhận" value={after.bar} max={100} />
            <small>{after.reached ? 'Đạt chỉ tiêu. Mục tiêu sẽ được khóa khi lưu.' : 'Còn thiếu ' + quantity(after.difference, goal.unit)}</small>
          </>}
        </div>
        <label className="field">Ngày ghi nhận<input className="control" type="date" required name="date" defaultValue={getPlanningDate()} /></label>
        <label className="field">Ghi chú<input className="control" maxLength={500} name="note" /></label>
        {error && <p className="status" role="alert">{error}</p>}
        <button className="action primary" disabled={busy || !valid || overflow}>{busy ? 'Đang lưu…' : after.reached ? 'Lưu và hoàn thành' : 'Lưu ghi nhận'}</button>
      </form>
    </Modal>
  );
}
