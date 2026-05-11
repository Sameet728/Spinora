import React, { useState, useEffect } from 'react';
import { db } from '../firebase/config';
import { collection, onSnapshot, query, doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const DEFAULT_SCHEME = [
  { id: 'implementation', label: 'Implementation', max: 10 },
  { id: 'presentation', label: 'Presentation', max: 10 },
  { id: 'viva', label: 'Viva / Q&A', max: 5 },
];

function EditSchemeModal({ scheme, onSave, onClose }) {
  const [items, setItems] = useState(scheme.map(s => ({ ...s })));
  const [newLabel, setNewLabel] = useState('');
  const [newMax, setNewMax] = useState(10);

  const addItem = () => {
    if (!newLabel.trim()) { toast.error('Enter a label'); return; }
    setItems(prev => [...prev, { id: Date.now().toString(), label: newLabel.trim(), max: Number(newMax) }]);
    setNewLabel(''); setNewMax(10);
  };

  const removeItem = (id) => setItems(prev => prev.filter(i => i.id !== id));
  const updateMax = (id, val) => setItems(prev => prev.map(i => i.id === id ? { ...i, max: Number(val) } : i));
  const updateLabel = (id, val) => setItems(prev => prev.map(i => i.id === id ? { ...i, label: val } : i));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Edit Marking Scheme</div>
        <p className="modal-subtitle">Customize evaluation criteria and max marks</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {items.map(item => (
            <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '1fr 80px auto', gap: 10, alignItems: 'center' }}>
              <input className="form-input" value={item.label} onChange={e => updateLabel(item.id, e.target.value)} placeholder="Criterion name" />
              <input className="form-input" type="number" min="1" max="100" value={item.max} onChange={e => updateMax(item.id, e.target.value)} />
              <button className="btn btn-danger btn-sm" onClick={() => removeItem(item.id)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        <div style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Add Criterion</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px auto', gap: 10, alignItems: 'center' }}>
            <input className="form-input" placeholder="e.g. Documentation" value={newLabel} onChange={e => setNewLabel(e.target.value)} />
            <input className="form-input" type="number" min="1" max="100" value={newMax} onChange={e => setNewMax(e.target.value)} />
            <button className="btn btn-primary btn-sm" onClick={addItem}>Add</button>
          </div>
        </div>

        <div style={{ background: 'var(--purple-glow)', borderRadius: 'var(--radius-sm)', padding: '10px 14px', fontSize: 13, color: 'var(--purple-light)', marginBottom: 20 }}>
          Total max marks: <strong>{items.reduce((a, i) => a + i.max, 0)}</strong>
        </div>

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => { onSave(items); onClose(); }}>Save Scheme</button>
        </div>
      </div>
    </div>
  );
}

export default function Evaluation() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [scheme, setScheme] = useState(DEFAULT_SCHEME);
  const [marks, setMarks] = useState({}); // { studentId: { criterionId: value } }
  const [showEditScheme, setShowEditScheme] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    // Load scheme from user-specific settings
    getDoc(doc(db, 'users', user.uid, 'settings', 'markingScheme')).then(snap => {
      if (snap.exists()) setScheme(snap.data().items || DEFAULT_SCHEME);
    });

    const unsub = onSnapshot(query(collection(db, 'users', user.uid, 'students')), snap => {
      setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.assignedTopic));
      setLoading(false);
    });

    // Load marks from user-specific evaluations
    const unsubMarks = onSnapshot(collection(db, 'users', user.uid, 'evaluations'), snap => {
      const m = {};
      snap.docs.forEach(d => { m[d.id] = d.data(); });
      setMarks(m);
    });

    return () => { unsub(); unsubMarks(); };
  }, [user]);

  const saveScheme = async (items) => {
    setScheme(items);
    await setDoc(doc(db, 'users', user.uid, 'settings', 'markingScheme'), { items });
    toast.success('Marking scheme updated');
  };

  const setMark = async (studentId, criterionId, value) => {
    const updated = { ...(marks[studentId] || {}), [criterionId]: Number(value) };
    setMarks(prev => ({ ...prev, [studentId]: updated }));
    await setDoc(doc(db, 'users', user.uid, 'evaluations', studentId), updated, { merge: true });
  };

  const getTotal = (studentId) => {
    const m = marks[studentId] || {};
    return scheme.reduce((sum, c) => sum + (m[c.id] || 0), 0);
  };

  const maxTotal = scheme.reduce((sum, c) => sum + c.max, 0);

  const resetAll = async () => {
    if (!window.confirm('Reset all evaluation marks? This cannot be undone.')) return;
    const batch = writeBatch(db);
    students.forEach(s => batch.delete(doc(db, 'users', user.uid, 'evaluations', s.id)));
    await batch.commit();
    setMarks({});
    toast.success('All evaluations reset');
  };

  const exportPDF = () => {
    const pdf = new jsPDF();
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(20);
    pdf.text('Student Evaluation Report', 14, 20);
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100);
    pdf.text(`Generated: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}`, 14, 28);
    pdf.text(`Marking Scheme — Total: ${maxTotal} marks`, 14, 35);

    const cols = ['Student', 'PRN', 'Topic', ...scheme.map(c => `${c.label} (/${c.max})`), `Total (/${maxTotal})`];
    const rows = students.map(s => [
      s.name, s.prn,
      s.assignedTopic ? (s.assignedTopic.length > 30 ? s.assignedTopic.slice(0, 30) + '…' : s.assignedTopic) : '—',
      ...scheme.map(c => marks[s.id]?.[c.id] ?? '—'),
      getTotal(s.id),
    ]);

    pdf.autoTable({
      head: [cols],
      body: rows,
      startY: 42,
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [124, 58, 237], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
    });

    pdf.save('spinora-evaluation.pdf');
    toast.success('PDF exported');
  };

  const exportCSV = () => {
    const cols = ['Student', 'PRN', 'Topic', ...scheme.map(c => c.label), 'Total'];
    const rows = students.map(s => [
      s.name, s.prn, s.assignedTopic || '',
      ...scheme.map(c => marks[s.id]?.[c.id] ?? 0),
      getTotal(s.id),
    ]);
    const csv = [cols, ...rows].map(r => r.join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'spinora-evaluation.csv';
    a.click();
    toast.success('CSV exported');
  };

  const schemeLabel = scheme.map(c => `${c.label}: ${c.max}`).join(' | ');
  const cols = `200px 150px ${scheme.map(() => '100px').join(' ')} 100px 120px`;

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Student Evaluation</h1>
          <p className="page-subtitle">Marking and performance reporting</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-danger btn-sm" onClick={resetAll}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="1,4 1,10 7,10" />
              <path d="M3.51 15a9 9 0 1 0 .49-3.5" />
            </svg>
            Reset
          </button>
          <button className="btn btn-secondary" onClick={exportCSV}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14,2 14,8 20,8" />
            </svg>
            Export CSV
          </button>
          <button className="btn btn-primary" onClick={exportPDF}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14,2 14,8 20,8" /><line x1="12" y1="18" x2="12" y2="12" /><line x1="9" y1="15" x2="15" y2="15" />
            </svg>
            Export PDF
          </button>
        </div>
      </div>

      {/* Marking scheme card */}
      <div className="card" style={{ marginBottom: 24, display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: 'var(--purple-glow)', border: '1px solid rgba(124,58,237,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="var(--purple-light)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }}>
            <circle cx="12" cy="12" r="3" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
          </svg>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Marking Scheme</div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{schemeLabel} | Total: {maxTotal}</div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setShowEditScheme(true)} style={{ color: 'var(--purple-light)' }}>
          Edit Scheme
        </button>
      </div>

      {/* Table */}
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <div className="table-header" style={{ gridTemplateColumns: cols, minWidth: 800 }}>
          <div className="th">Student Name</div>
          <div className="th">PRN</div>
          {scheme.map(c => <div key={c.id} className="th">{c.label} <span style={{ opacity: 0.5 }}>/{c.max}</span></div>)}
          <div className="th">Total</div>
          <div className="th">Actions</div>
        </div>

        {loading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
        ) : students.length === 0 ? (
          <div className="table-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14,2 14,8 20,8" />
            </svg>
            <p>No evaluations pending</p>
          </div>
        ) : (
          students.map(s => (
            <div key={s.id} className="table-row" style={{ gridTemplateColumns: cols, minWidth: 800 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{s.name}</div>
              <div style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--text2)' }}>{s.prn}</div>
              {scheme.map(c => (
                <div key={c.id}>
                  <input
                    type="number" min="0" max={c.max}
                    value={marks[s.id]?.[c.id] ?? ''}
                    onChange={e => setMark(s.id, c.id, Math.min(c.max, Math.max(0, e.target.value)))}
                    className="form-input"
                    style={{ width: '70px', padding: '6px 10px', fontSize: 13, textAlign: 'center' }}
                    placeholder="0"
                  />
                </div>
              ))}
              <div>
                <span style={{
                  fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16,
                  color: getTotal(s.id) >= maxTotal * 0.7 ? 'var(--green)' : getTotal(s.id) >= maxTotal * 0.4 ? 'var(--amber)' : 'var(--text)',
                }}>
                  {getTotal(s.id)}/{maxTotal}
                </span>
              </div>
              <div>
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>
                  {Math.round((getTotal(s.id) / maxTotal) * 100)}%
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {showEditScheme && <EditSchemeModal scheme={scheme} onSave={saveScheme} onClose={() => setShowEditScheme(false)} />}
    </div>
  );
}
