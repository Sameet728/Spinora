import React, { useState, useEffect } from 'react';
import { db } from '../firebase/config';
import { collection, onSnapshot, query, orderBy, deleteDoc, doc, writeBatch, getDocs } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

export default function History() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showDetail, setShowDetail] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, 'users', user.uid, 'assignments'), orderBy('assignedAt', 'desc')),
      snap => {
        setAssignments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoading(false);
      }
    );
    return unsub;
  }, [user]);

  const filtered = assignments.filter(a =>
    a.studentName?.toLowerCase().includes(search.toLowerCase()) ||
    a.prn?.toLowerCase().includes(search.toLowerCase()) ||
    a.topicText?.toLowerCase().includes(search.toLowerCase())
  );

  const resetAll = async () => {
    setShowResetConfirm(false);
    setLoading(true);
    try {
      const batch = writeBatch(db);

      // 1. Delete all assignment logs from the user's 'assignments' collection
      const snap = await getDocs(collection(db, 'users', user.uid, 'assignments'));
      snap.docs.forEach(d => batch.delete(d.ref));

      // 2. Reset assignment status in user's 'students' collection (DO NOT DELETE)
      const studentSnap = await getDocs(collection(db, 'users', user.uid, 'students'));
      studentSnap.docs.forEach(d => {
        batch.update(d.ref, {
          assignedTopic: null,
          assignedTopicId: null,
          assignedAt: null,
          assigned: false
        });
      });

      // 3. Mark all topics as unassigned in user's 'topics' collection (DO NOT DELETE)
      const topicSnap = await getDocs(collection(db, 'users', user.uid, 'topics'));
      topicSnap.docs.forEach(d => {
        batch.update(d.ref, { assigned: false });
      });

      await batch.commit();
      toast.success('Assignment history reset successfully.');
    } catch (err) {
      console.error('Reset error:', err);
      toast.error('Reset failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const exportPDF = () => {
    const pdf = new jsPDF();
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.text('Assignment Logs — SPINORA', 14, 20);
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100);
    pdf.text(`Total assignments: ${assignments.length}`, 14, 30);
    pdf.text(`Exported: ${new Date().toLocaleString('en-IN')}`, 14, 37);

    pdf.autoTable({
      head: [['PRN', 'Student Name', 'Topic Statement', 'Assigned At']],
      body: assignments.map(a => [
        a.prn,
        a.studentName,
        a.topicText?.length > 60 ? a.topicText.slice(0, 60) + '…' : a.topicText,
        a.assignedAt?.toDate
          ? new Date(a.assignedAt.toDate()).toLocaleString('en-IN')
          : '—',
      ]),
      startY: 44,
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [124, 58, 237], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 243, 255] },
      columnStyles: { 2: { cellWidth: 80 } },
    });

    pdf.save('spinora-assignment-logs.pdf');
    toast.success('PDF downloaded');
  };

  const total = assignments.length;
  const completionPct = 0; // Could calculate from total students
  const topicsLeft = 0;

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Assignment Logs</h1>
          <p className="page-subtitle">Historical record of selections</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={exportPDF}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7,10 12,15 17,10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download PDF
          </button>
          <button className="btn btn-danger" onClick={() => setShowResetConfirm(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="1,4 1,10 7,10" /><path d="M3.51 15a9 9 0 1 0 .49-3.5" />
            </svg>
            Reset All Assignments
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid-3" style={{ marginBottom: 24 }}>
        {[
          {
            label: 'Total Assigned',
            value: total,
            color: 'var(--purple-light)',
            bg: 'var(--purple-glow)',
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20,6 9,17 4,12" />
              </svg>
            ),
          },
          {
            label: 'Completion %',
            value: `${total > 0 ? 100 : 0}%`,
            color: 'var(--blue)',
            bg: 'rgba(59,130,246,0.12)',
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="12,8 12,12 14,14" /><path d="M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5" />
              </svg>
            ),
          },
          {
            label: 'Problems Left',
            value: 0,
            color: 'var(--amber)',
            bg: 'rgba(245,158,11,0.12)',
            icon: (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            ),
          },
        ].map((card, i) => (
          <div key={i} className="stat-card">
            <div className="stat-icon" style={{ background: card.bg, color: card.color }}>{card.icon}</div>
            <div className="stat-label">{card.label}</div>
            <div className="stat-value" style={{ color: card.color }}>{card.value}</div>
          </div>
        ))}
      </div>

      <div className="search-bar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input placeholder="Search by student, PRN or topic..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="table-container">
        <div className="table-header" style={{ gridTemplateColumns: '140px 200px 1fr 160px' }}>
          <div className="th">PRN</div>
          <div className="th">Student Name</div>
          <div className="th">Topic Statement</div>
          <div className="th">Timestamp</div>
        </div>

        {loading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
        ) : filtered.length === 0 ? (
          <div className="table-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 4h16v16H4z" /><path d="M9 9h6M9 13h6M9 17h4" />
            </svg>
            <p>No assignment logs found</p>
          </div>
        ) : (
          filtered.map(a => (
            <div
              key={a.id}
              className="table-row"
              style={{ gridTemplateColumns: '140px 200px 1fr 160px', cursor: 'pointer' }}
              onClick={() => setShowDetail(a)}
            >
              <div style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--text2)' }}>{a.prn}</div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{a.studentName}</div>
              <div style={{ fontSize: 13, color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {a.topicText}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                {a.assignedAt?.toDate
                  ? new Date(a.assignedAt.toDate()).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                  : '—'}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Detail modal */}
      {showDetail && (
        <div className="modal-overlay" onClick={() => setShowDetail(null)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: 'var(--purple-glow)', border: '1px solid rgba(124,58,237,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--purple-light)', fontSize: 18,
              }}>
                {showDetail.studentName?.[0]}
              </div>
              <div>
                <div className="modal-title" style={{ marginBottom: 2 }}>{showDetail.studentName}</div>
                <div style={{ fontSize: 13, color: 'var(--text3)' }}>PRN: {showDetail.prn}</div>
              </div>
            </div>

            <div style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: 20, marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                Assigned Topic
              </div>
              <p style={{ fontSize: 15, lineHeight: 1.7, color: 'var(--text)' }}>{showDetail.topicText}</p>
            </div>

            <div style={{ fontSize: 12, color: 'var(--text3)' }}>
              Assigned on: {showDetail.assignedAt?.toDate
                ? new Date(showDetail.assignedAt.toDate()).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })
                : '—'}
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowDetail(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
      {/* Reset confirmation modal */}
      {showResetConfirm && (
        <div className="modal-overlay" onClick={() => setShowResetConfirm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12, flexShrink: 0,
                background: 'var(--red-glow)', border: '1px solid rgba(239,68,68,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }}>
                  <polyline points="3,6 5,6 21,6" /><path d="M19,6l-1,14H6L5,6" /><path d="M10,11v6" /><path d="M14,11v6" /><path d="M9,6V4h6v2" />
                </svg>
              </div>
              <div className="modal-title">Reset Assignment History?</div>
            </div>
            <p style={{ color: 'var(--text2)', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>
              Are you sure you want to reset assignment history? This will clear all logs and make students available for new assignments. <strong style={{ color: 'var(--text)' }}>Students and Topics will NOT be deleted.</strong>
            </p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowResetConfirm(false)}>Cancel</button>
              <button className="btn btn-danger" onClick={resetAll}>Yes, Reset All</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
