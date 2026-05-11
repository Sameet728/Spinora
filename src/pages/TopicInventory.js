import React, { useState, useEffect, useCallback } from 'react';
import { db } from '../firebase/config';
import { collection, addDoc, deleteDoc, doc, onSnapshot, query, writeBatch, serverTimestamp, getDocs, limit } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useDropzone } from 'react-dropzone';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

const SAMPLE_TOPICS = [
  'Library Management System', 'Online Quiz Platform', 'Hospital Appointment App',
  'Smart Inventory Tracker', 'E-Commerce Website', 'Real-time Chat Application',
  'Weather Dashboard', 'Student Grade Portal', 'Food Delivery App', 'URL Shortener',
  'Blog CMS', 'Portfolio Website', 'Task Manager App', 'Movie Review Platform',
  'Bus Ticket Booking', 'Banking System Simulator', 'Social Media Dashboard', 'Job Portal',
  'Online Learning Platform', 'Expense Tracker', 'Recipe App', 'Fitness Tracker',
  'Event Management System', 'Attendance System', 'Voting System',
  'Room Booking App', 'Parking Management System', 'Medical Record System',
  'Chatbot Application', 'Face Detection App', 'Language Translator',
  'Image Gallery App', 'News Aggregator', 'Music Player', 'Code Editor Online',
  'Video Streaming Platform', 'PDF Editor', 'QR Code Generator', 'Virtual Classroom',
  'Student Forum App',
];

function AddTopicModal({ onClose, onAdd }) {
  const [text, setText] = useState('');
  const MAX = 400;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Add New Topic</div>
        <p className="modal-subtitle">Write a project/problem statement (max 400 characters)</p>
        <div className="form-group">
          <textarea
            className="form-input"
            placeholder="Describe the project topic or problem statement..."
            value={text}
            onChange={e => e.target.value.length <= MAX && setText(e.target.value)}
            rows={6}
          />
          <div className={`char-count ${text.length >= MAX ? 'over' : ''}`}>
            {text.length}/{MAX}
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => { if (text.trim()) { onAdd(text.trim()); onClose(); } else toast.error('Topic cannot be empty'); }}>
            Add Topic
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ title, message, onConfirm, onCancel }) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-title">{title}</div>
        <p style={{ color: 'var(--text2)', fontSize: 14, marginBottom: 24 }}>{message}</p>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}

export default function TopicInventory() {
  const { user } = useAuth();
  const [topics, setTopics] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(query(collection(db, 'users', user.uid, 'topics')), async (snap) => {
      const userTopics = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Fallback: migrate from global if private pool is empty
      if (userTopics.length === 0 && !loading) {
        try {
          const legacySnap = await getDocs(query(collection(db, 'topics'), limit(100)));
          if (!legacySnap.empty) {
            const batch = writeBatch(db);
            legacySnap.docs.forEach(ldoc => {
              const newRef = doc(collection(db, 'users', user.uid, 'topics'));
              batch.set(newRef, { ...ldoc.data(), migrated: true });
            });
            await batch.commit();
          }
        } catch {}
      }
      setTopics(userTopics);
      setLoading(false);
    });
    return unsub;
  }, [user, loading]);

  const filtered = topics.filter(t => t.text?.toLowerCase().includes(search.toLowerCase()));

  const addTopic = async (text) => {
    try {
      await addDoc(collection(db, 'users', user.uid, 'topics'), { text, assigned: false, createdAt: serverTimestamp() });
      toast.success('Topic added');
    } catch { toast.error('Failed to add topic'); }
  };

  const addSampleTopic = async (text) => {
    try {
      await addDoc(collection(db, 'users', user.uid, 'topics'), { text, assigned: false, createdAt: serverTimestamp() });
      toast.success(`"${text}" added to pool`);
    } catch { toast.error('Failed to add'); }
  };

  const addAllSamples = async () => {
    setBulkLoading(true);
    try {
      const batch = writeBatch(db);
      SAMPLE_TOPICS.forEach(text => {
        const ref = doc(collection(db, 'users', user.uid, 'topics'));
        batch.set(ref, { text, assigned: false, createdAt: serverTimestamp() });
      });
      await batch.commit();
      toast.success(`${SAMPLE_TOPICS.length} sample topics added`);
    } catch { toast.error('Failed'); }
    setBulkLoading(false);
  };

  const deleteTopic = async (id) => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'topics', id));
      toast.success('Topic deleted');
    } catch { toast.error('Delete failed'); }
  };

  const deleteBulk = async () => {
    try {
      const batch = writeBatch(db);
      selected.forEach(id => batch.delete(doc(db, 'users', user.uid, 'topics', id)));
      await batch.commit();
      setSelected(new Set());
      toast.success(`${selected.size} topics deleted`);
    } catch { toast.error('Bulk delete failed'); }
  };

  // Import from file
  const onDrop = useCallback(async (files) => {
    const file = files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (!rawData || rawData.length === 0) {
          toast.error('The file is empty');
          return;
        }

        const IGNORED_LABELS = ['prn', 'question no', 'question', 'id', 'serial no', 'index', 'roll no', 'sr no', 'topic', 'statement'];

        // 1. Identify valid columns and filter rows
        let questionColIndex = -1;
        const firstRow = rawData[0] || [];

        // Try to find the "Question" or "Topic" column by header
        for (let i = 0; i < firstRow.length; i++) {
          const cell = String(firstRow[i] || '').toLowerCase().trim();
          if (cell === 'question' || cell === 'topic' || cell === 'problem statement' || cell === 'statement') {
            questionColIndex = i;
            break;
          }
        }

        // If no explicit header, find the first column that isn't a known "ID/No" header
        if (questionColIndex === -1) {
          for (let i = 0; i < firstRow.length; i++) {
            const cell = String(firstRow[i] || '').toLowerCase().trim();
            if (!IGNORED_LABELS.includes(cell) && cell !== '') {
              questionColIndex = i;
              break;
            }
          }
        }

        // If still not found, default to the last column if it's not empty, or the first column
        if (questionColIndex === -1) questionColIndex = firstRow.length > 1 ? 1 : 0;

        const processedTexts = [];
        const seen = new Set();

        rawData.forEach((row, idx) => {
          // Skip empty rows
          if (!row || row.length === 0) return;

          // Get the value from the identified question column
          let val = String(row[questionColIndex] || '').trim();

          // If the column we picked is empty for this row, try to find ANY non-empty cell that isn't a number
          if (!val) {
            val = row.find(cell => {
              const c = String(cell || '').trim();
              return c && isNaN(c) && !IGNORED_LABELS.includes(c.toLowerCase());
            }) || '';
          }

          const lowerVal = val.toLowerCase();

          // 2. Sanitize and Filter
          if (!val ||
            val === 'undefined' ||
            val === 'null' ||
            IGNORED_LABELS.includes(lowerVal) ||
            /^\s*$/.test(val)
          ) return;

          // Avoid duplicates and headers even if they appear in later rows
          if (!seen.has(lowerVal)) {
            processedTexts.push(val);
            seen.add(lowerVal);
          }
        });

        if (processedTexts.length === 0) {
          toast.error('No valid question data found in file');
          return;
        }

        const batch = writeBatch(db);
        processedTexts.forEach(text => {
          const ref = doc(collection(db, 'users', user.uid, 'topics'));
          batch.set(ref, { text: text.slice(0, 400), assigned: false, createdAt: serverTimestamp() });
        });

        await batch.commit();
        toast.success(`✅ ${processedTexts.length} topics imported successfully!`);
      } catch (err) {
        console.error('Import error:', err);
        toast.error('Import failed. Please check file format.');
      }
    };
    reader.readAsBinaryString(file);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, multiple: false });

  const toggleSelect = (id) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const totalTopics = topics.length;
  const available = topics.filter(t => !t.assigned).length;
  const assigned = topics.filter(t => t.assigned).length;

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Topic Inventory</h1>
          <p className="page-subtitle">Manage project pool and availability</p>
        </div>
        <div className="header-actions">
          {selected.size > 0 && (
            <button className="btn btn-danger" onClick={() => setDeleteTarget('bulk')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3,6 5,6 21,6" /><path d="M19,6l-1,14H6L5,6" /><path d="M10,11v6" /><path d="M14,11v6" /><path d="M9,6V4h6v2" />
              </svg>
              Delete ({selected.size})
            </button>
          )}
          <button className="btn btn-secondary" onClick={addAllSamples} disabled={bulkLoading}>
            {bulkLoading ? <div className="spinner" /> : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Bulk Add ({SAMPLE_TOPICS.length})
              </>
            )}
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Topic
          </button>
        </div>
      </div>

      {/* Stats */}
      <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px 28px', marginBottom: 24, display: 'flex', gap: 40 }}>
        {[
          { label: 'Total Topics', value: totalTopics, color: 'var(--text)' },
          { label: 'Available', value: available, color: 'var(--green)' },
          { label: 'Assigned', value: assigned, color: 'var(--purple-light)' },
        ].map((s, i) => (
          <div key={i}>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 24 }}>
        {/* Left: Sample topics */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 13, height: 13 }}>
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            Sample Topics
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, maxHeight: 500, overflowY: 'auto', paddingRight: 4 }}>
            {SAMPLE_TOPICS.map((t, i) => (
              <div key={i} className="topic-item">
                <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{t}</span>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '5px 10px', flexShrink: 0 }}
                  onClick={() => addSampleTopic(t)}
                  title="Add to pool"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Pool */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 14 }}>
            Your Pool
          </div>

          {/* Search */}
          <div className="search-bar" style={{ marginBottom: 12 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input placeholder="Filter pool..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          {/* Dropzone for import */}
          <div {...getRootProps()} className={`dropzone ${isDragActive ? 'active' : ''}`} style={{ marginBottom: 12, padding: '20px 16px' }}>
            <input {...getInputProps()} />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17,8 12,3 7,8" /><line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <p style={{ fontSize: 12 }}>Drop file to import topics</p>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text3)', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 32, height: 32, margin: '0 auto 10px', display: 'block', opacity: 0.3 }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17,8 12,3 7,8" /><line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              No topics found in pool
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}>
              {filtered.map(topic => (
                <div key={topic.id} style={{
                  background: 'var(--bg3)', border: `1px solid ${selected.has(topic.id) ? 'var(--purple)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius-sm)', padding: '10px 12px',
                  display: 'flex', alignItems: 'flex-start', gap: 8, animation: 'fadeIn 0.3s ease',
                }}>
                  <div className={`checkbox ${selected.has(topic.id) ? 'checked' : ''}`} style={{ marginTop: 2 }} onClick={() => toggleSelect(topic.id)}>
                    {selected.has(topic.id) && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20,6 9,17 4,12" />
                      </svg>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text)' }}>{topic.text}</p>
                    {topic.assigned && <span className="badge badge-green" style={{ marginTop: 6 }}>Assigned</span>}
                  </div>
                  <button
                    className="btn btn-danger btn-sm"
                    style={{ padding: '5px 8px', flexShrink: 0 }}
                    onClick={() => setDeleteTarget(topic.id)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3,6 5,6 21,6" /><path d="M19,6l-1,14H6L5,6" /><path d="M9,6V4h6v2" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showAdd && <AddTopicModal onClose={() => setShowAdd(false)} onAdd={addTopic} />}
      {deleteTarget && (
        <ConfirmModal
          title={deleteTarget === 'bulk' ? `Delete ${selected.size} Topics?` : 'Delete Topic?'}
          message="This action cannot be undone."
          onConfirm={async () => {
            if (deleteTarget === 'bulk') await deleteBulk();
            else await deleteTopic(deleteTarget);
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
