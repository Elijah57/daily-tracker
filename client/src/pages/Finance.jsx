import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { todayISO, addDaysISO, fmt, fmtShort } from '../utils.js';

const CATEGORIES = ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Fun', 'Airtime', 'Savings', 'Other'];

function money(cents) {
  return '₦' + ((cents || 0) / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function dayLabel(dateStr) {
  if (dateStr === todayISO()) return 'Today';
  if (dateStr === addDaysISO(todayISO(), -1)) return 'Yesterday';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function emptyForm() {
  return { amount: '', category: '', note: '', date: todayISO() };
}

export default function Finance() {
  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [s, list] = await Promise.all([api('/expenses/summary'), api('/expenses?days=90')]);
      setSummary(s);
      setExpenses(list || []);
    } catch {
      // leave whatever is already rendered
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function resetForm() {
    setForm(emptyForm());
    setEditingId(null);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const amountNum = Number(String(form.amount).replace(/,/g, ''));
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    const payload = {
      amount: Math.round(amountNum * 100),
      category: form.category.trim() || null,
      note: form.note.trim() || null,
      date: form.date || todayISO(),
    };
    setSaving(true);
    try {
      if (editingId) {
        await api(`/expenses/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api('/expenses', { method: 'POST', body: JSON.stringify(payload) });
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err.message || 'Could not save expense.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(ex) {
    setEditingId(ex.id);
    setForm({
      amount: String(ex.amount / 100),
      category: ex.category || '',
      note: ex.note || '',
      date: ex.date,
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(id) {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await api(`/expenses/${id}`, { method: 'DELETE' });
      if (editingId === id) resetForm();
      await load();
    } catch {
      // ignore
    }
  }

  if (loading && !summary) return <div className="loading">Loading…</div>;

  const last30 = summary?.last30 || [];
  const maxDay = Math.max(0, ...last30.map((d) => d.total));
  const byCategory = summary?.byCategory || [];
  const maxCat = Math.max(0, ...byCategory.map((c) => c.total));
  const byMonth = summary?.byMonth || [];
  const maxMonth = Math.max(0, ...byMonth.map((m) => m.total));
  const byWeek = summary?.byWeek || [];
  const maxWeek = Math.max(0, ...byWeek.map((w) => w.total));

  const groups = [];
  for (const ex of expenses) {
    const last = groups[groups.length - 1];
    if (last && last.date === ex.date) last.items.push(ex);
    else groups.push({ date: ex.date, items: [ex] });
  }

  return (
    <div className="page">
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 4 }}>Money</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
          Log what you spend and see how it adds up by day, week and month.
        </p>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 22 }}>
        <div className="stat">
          <div className="label">Today</div>
          <div className="value">{money(summary?.today)}</div>
          <div className="sub">{summary?.today ? 'spent today' : 'nothing logged yet'}</div>
        </div>
        <div className="stat">
          <div className="label">This week</div>
          <div className="value">{money(summary?.week)}</div>
          <div className="sub">since Sunday</div>
        </div>
        <div className="stat">
          <div className="label">This month</div>
          <div className="value">{money(summary?.month)}</div>
          <div className="sub">{new Date().toLocaleDateString(undefined, { month: 'long' })} so far</div>
        </div>
        <div className="stat">
          <div className="label">All time</div>
          <div className="value">{money(summary?.allTime)}</div>
          <div className="sub">
            {summary?.count ?? 0} entries · avg {money(summary?.avgPerDay)}/day
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="section-title">{editingId ? 'Edit expense' : 'Log an expense'}</div>
        {error && <div className="error">{error}</div>}
        <form className="expense-form" onSubmit={submit}>
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="Amount (₦)"
            value={form.amount}
            onChange={(e) => setField('amount', e.target.value)}
            required
          />
          <input
            list="expense-categories"
            placeholder="Category"
            value={form.category}
            onChange={(e) => setField('category', e.target.value)}
          />
          <datalist id="expense-categories">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <input
            placeholder="Note (optional)"
            value={form.note}
            onChange={(e) => setField('note', e.target.value)}
          />
          <input type="date" value={form.date} onChange={(e) => setField('date', e.target.value)} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" type="submit" disabled={saving} style={{ justifyContent: 'center' }}>
              {editingId ? 'Save' : 'Add'}
            </button>
            {editingId && (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 22 }}>
        <div className="card">
          <div className="section-title">Last 30 days</div>
          <div className="chart">
            <div className="chart-bars">
              {last30.map((d) => (
                <div key={d.date} className="chart-col" title={`${dayLabel(d.date)} — ${money(d.total)}`}>
                  <div
                    className="chart-bar expense"
                    style={{ height: `${d.total ? Math.max(6, (d.total / maxDay) * 100) : 3}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="chart-foot">
              <span>{last30.length ? last30[0].date.slice(5).replace('-', '/') : '—'}</span>
              <span>{todayISO().slice(5).replace('-', '/')}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="section-title">By category</div>
          {byCategory.length === 0 ? (
            <div className="empty">Log an expense to see a breakdown.</div>
          ) : (
            byCategory.map((c) => (
              <div key={c.category} className="cat-row">
                <span className="cat-name" title={c.category}>
                  {c.category}
                </span>
                <span className="cat-track">
                  <span className="cat-fill" style={{ width: `${maxCat ? (c.total / maxCat) * 100 : 0}%` }} />
                </span>
                <span className="cat-total">{money(c.total)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 22 }}>
        <div className="card">
          <div className="section-title">By month</div>
          {byMonth.map((m) => (
            <div key={m.month} className="cat-row">
              <span className="cat-name">{fmt(m.month)}</span>
              <span className="cat-track">
                <span
                  className="cat-fill gold"
                  style={{ width: `${maxMonth ? (m.total / maxMonth) * 100 : 0}%` }}
                />
              </span>
              <span className="cat-total">{money(m.total)}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="section-title">Last 12 weeks</div>
          {byWeek.map((w) => (
            <div key={w.start} className="cat-row">
              <span className="cat-name" title={`Week of ${fmtShort(w.start)}`}>
                {fmtShort(w.start)}
              </span>
              <span className="cat-track">
                <span
                  className="cat-fill gold"
                  style={{ width: `${maxWeek ? (w.total / maxWeek) * 100 : 0}%` }}
                />
              </span>
              <span className="cat-total">{money(w.total)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-title">Recent expenses</div>
        {groups.length === 0 ? (
          <div className="empty">Nothing logged in the last 90 days.</div>
        ) : (
          <div className="h-list">
            {groups.map((g) => (
              <div key={g.date} className="h-group">
                <div className="h-date">
                  <span>{dayLabel(g.date)}</span>
                  <span className="h-count">{money(g.items.reduce((sum, x) => sum + x.amount, 0))}</span>
                </div>
                {g.items.map((ex) => (
                  <div key={ex.id} className="expense-item">
                    <span className="expense-cat">{ex.category || 'Uncategorized'}</span>
                    {ex.note && (
                      <span className="expense-note" title={ex.note}>
                        {ex.note}
                      </span>
                    )}
                    <span className="expense-amount">{money(ex.amount)}</span>
                    <span className="expense-actions">
                      <button className="mini-btn" onClick={() => startEdit(ex)}>
                        Edit
                      </button>
                      <button className="mini-btn danger" onClick={() => remove(ex.id)}>
                        Delete
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
