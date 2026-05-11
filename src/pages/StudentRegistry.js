import React, { useState, useEffect, useCallback } from 'react';
import { db } from '../firebase/config';
import {
  collection, addDoc, deleteDoc, doc,
  onSnapshot, query, writeBatch, serverTimestamp
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useDropzone } from 'react-dropzone';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

/* ─── Confirm Delete Modal ─── */
function ConfirmModal({ title, message, onConfirm, onCancel }) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:16 }}>
          <div style={{
            width:44, height:44, borderRadius:12, flexShrink:0,
            background:'var(--red-glow)', border:'1px solid rgba(239,68,68,0.3)',
            display:'flex', alignItems:'center', justifyContent:'center',
          }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" style={{width:20,height:20}}>
              <polyline points="3,6 5,6 21,6"/>
              <path d="M19,6l-1,14H6L5,6"/>
              <path d="M10,11v6"/><path d="M14,11v6"/>
              <path d="M9,6V4h6v2"/>
            </svg>
          </div>
          <div>
            <div className="modal-title" style={{marginBottom:2}}>{title}</div>
            <p style={{ color:'var(--text2)', fontSize:13 }}>{message}</p>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm}>Yes, Delete</button>
        </div>
      </div>
    </div>
  );
}

/* ─── Add Student Modal ─── */
function AddStudentModal({ onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [prn,  setPrn]  = useState('');
  const [loading, setLoading] = useState(false);

  const handleKeyDown = (e) => { if (e.key === 'Enter') handleSubmit(); };

  const handleSubmit = async () => {
    const trimName = name.trim();
    const trimPrn  = prn.trim();
    if (!trimName) { toast.error('Student name is required'); return; }
    if (!trimPrn)  { toast.error('PRN / Roll number is required'); return; }

    setLoading(true);
    try {
      await addDoc(collection(db, 'users', user.uid, 'students'), {
        name: trimName,
        prn: trimPrn,
        assignedTopic: null,
        assignedTopicId: null,
        assignedAt: null,
        createdAt: serverTimestamp(),
      });
      toast.success(`✅ ${trimName} added to registry`);
      onClose();
    } catch (err) {
      console.error('Add student error:', err);
      if (err.code === 'permission-denied') {
        toast.error('❌ Permission denied — check Firestore rules (allow auth users to write)');
      } else {
        toast.error(`❌ Failed: ${err.message}`);
      }
    }
    setLoading(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Add New Student</div>
        <p className="modal-subtitle">Register a student to the class registry</p>

        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div className="form-group">
            <label className="form-label">Full Name *</label>
            <input
              className="form-input"
              placeholder="e.g. Rahul Sharma"
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">PRN / Roll Number *</label>
            <input
              className="form-input"
              placeholder="e.g. 2021CS001"
              value={prn}
              onChange={e => setPrn(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
        </div>

        {/* Helper note */}
        <div style={{
          marginTop:16, padding:'10px 14px',
          background:'rgba(124,58,237,0.08)', borderRadius:8,
          border:'1px solid rgba(124,58,237,0.15)',
          fontSize:12, color:'var(--text3)', lineHeight:1.5,
        }}>
          💡 Press <strong style={{color:'var(--purple-light)'}}>Enter</strong> or click Add Student to save.
        </div>

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading
              ? <><div className="spinner" style={{width:14,height:14}}/> Adding...</>
              : <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                  Add Student
                </>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Import Modal ─── */
function ImportModal({ onClose }) {
  const { user } = useAuth();
  const [rows, setRows]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');

  const parseFile = useCallback((file) => {
    setParseError('');
    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target.result;
        const wb = XLSX.read(data, { type: 'binary' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        if (!rawData || rawData.length === 0) {
          setParseError('The file is empty');
          setRows([]);
          return;
        }

        const IGNORED_LABELS = ['prn', 'roll', 'id', 'serial', 'index', 'name', 'student name', 'roll no', 'sr no', 'question', 'topic'];
        
        // Identify columns
        let nameIdx = -1;
        let prnIdx = -1;
        const firstRow = rawData[0] || [];

        firstRow.forEach((cell, i) => {
          const val = String(cell || '').toLowerCase().trim();
          if (val === 'name' || val === 'student name' || val === 'full name') nameIdx = i;
          if (val === 'prn' || val === 'roll' || val === 'roll no' || val === 'id') prnIdx = i;
        });

        // Default mapping if headers not clear
        if (nameIdx === -1) nameIdx = 0;
        if (prnIdx === -1) prnIdx = firstRow.length > 1 ? 1 : 0;

        const parsed = [];
        const seen = new Set();

        rawData.forEach((row, idx) => {
          if (!row || row.length === 0) return;

          let name = String(row[nameIdx] || '').trim();
          let prn  = String(row[prnIdx] || '').trim();

          // Swap if we detected the wrong order (e.g. PRN in col0, Name in col1)
          // or if one is clearly a label
          if (IGNORED_LABELS.includes(name.toLowerCase()) || IGNORED_LABELS.includes(prn.toLowerCase())) {
             return; // Skip header/label rows
          }

          if (name && prn) {
            const key = `${name}-${prn}`.toLowerCase();
            if (!seen.has(key)) {
              parsed.push({ name, prn });
              seen.add(key);
            }
          } else if (name && !prn) {
            const key = `${name}-auto`.toLowerCase();
            if (!seen.has(key)) {
              parsed.push({ name, prn: `IMP-${idx + 1}` });
              seen.add(key);
            }
          }
        });

        if (parsed.length === 0) {
          setParseError('No valid student data found. Expected: Column with Name and Column with PRN.');
          setRows([]);
        } else {
          setRows(parsed);
        }
      } catch (err) {
        console.error('Parse error:', err);
        setParseError(`Could not read file: ${err.message}`);
        setRows([]);
      }
    };

    reader.onerror = () => setParseError('Failed to read file. Please try again.');
    reader.readAsBinaryString(file);
  }, []);

  const onDrop = useCallback((accepted, rejected) => {
    if (rejected.length > 0) {
      toast.error('Only .xlsx, .xls, or .csv files are accepted');
      return;
    }
    if (accepted.length > 0) parseFile(accepted[0]);
  }, [parseFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.ms-excel': ['.xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'text/csv': ['.csv'],
      'text/plain': ['.csv'],
    },
    multiple: false,
  });

  const handleImport = async () => {
    if (rows.length === 0) { toast.error('No valid rows to import'); return; }
    setLoading(true);
    try {
      // Import in batches of 500 (Firestore limit)
        const BATCH_SIZE = 400;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const batch = writeBatch(db);
          const chunk = rows.slice(i, i + BATCH_SIZE);
          chunk.forEach(r => {
            const ref = doc(collection(db, 'users', user.uid, 'students'));
            batch.set(ref, {
            name: r.name,
            prn: r.prn,
            assignedTopic: null,
            assignedTopicId: null,
            assignedAt: null,
            createdAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
      toast.success(`✅ ${rows.length} students imported successfully!`);
      onClose();
    } catch (err) {
      console.error('Import error:', err);
      if (err.code === 'permission-denied') {
        toast.error('❌ Permission denied — update your Firestore security rules');
      } else {
        toast.error(`❌ Import failed: ${err.message}`);
      }
    }
    setLoading(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Import Students</div>
        <p className="modal-subtitle">
          Upload a CSV or Excel file — Column A: <strong>Name</strong>, Column B: <strong>PRN</strong>
        </p>

        {/* Dropzone */}
        <div {...getRootProps()} className={`dropzone ${isDragActive ? 'active' : ''}`}
          style={{ marginBottom:16 }}>
          <input {...getInputProps()} />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17,8 12,3 7,8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          {isDragActive
            ? <p style={{color:'var(--purple-light)'}}>Drop the file here...</p>
            : <p>{fileName ? `📄 ${fileName} — click to change` : 'Drag & drop or click to browse'}</p>
          }
          <span>.xlsx · .xls · .csv supported</span>
        </div>

        {/* Parse error */}
        {parseError && (
          <div style={{
            padding:'10px 14px', background:'var(--red-glow)',
            border:'1px solid rgba(239,68,68,0.3)', borderRadius:8,
            fontSize:13, color:'var(--red)', marginBottom:16,
          }}>
            ⚠️ {parseError}
          </div>
        )}

        {/* Template hint */}
        <div style={{
          padding:'10px 14px', background:'var(--bg3)',
          border:'1px solid var(--border)', borderRadius:8,
          fontSize:12, color:'var(--text3)', marginBottom:16,
        }}>
          <strong style={{color:'var(--text2)'}}>Expected format:</strong>
          <div style={{fontFamily:'monospace', marginTop:6, lineHeight:1.8}}>
            <div>Rahul Sharma &nbsp;&nbsp;&nbsp; 2021CS001</div>
            <div>Priya Patel &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 2021CS002</div>
            <div>Amit Kumar &nbsp;&nbsp;&nbsp;&nbsp; 2021CS003</div>
          </div>
        </div>

        {/* Preview table */}
        {rows.length > 0 && (
          <div style={{
            background:'var(--bg3)', border:'1px solid var(--border)',
            borderRadius:'var(--radius-sm)', overflow:'hidden', marginBottom:16,
            maxHeight:240, overflowY:'auto',
          }}>
            <div style={{
              padding:'8px 16px', background:'var(--bg4)', borderBottom:'1px solid var(--border)',
              fontSize:11, fontWeight:600, color:'var(--green)', letterSpacing:'0.08em',
              textTransform:'uppercase',
            }}>
              ✓ {rows.length} students ready to import
            </div>
            {rows.slice(0, 12).map((r, i) => (
              <div key={i} style={{
                padding:'9px 16px', borderBottom:'1px solid var(--border)',
                display:'flex', gap:24, fontSize:13, alignItems:'center',
              }}>
                <span style={{flex:1, fontWeight:500}}>{r.name}</span>
                <span style={{
                  fontFamily:'monospace', fontSize:12,
                  color:'var(--text3)', background:'var(--bg4)',
                  padding:'2px 8px', borderRadius:4,
                }}>
                  {r.prn}
                </span>
              </div>
            ))}
            {rows.length > 12 && (
              <div style={{padding:'8px 16px', fontSize:12, color:'var(--text3)'}}>
                + {rows.length - 12} more students...
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={handleImport}
            disabled={loading || rows.length === 0}
          >
            {loading
              ? <><div className="spinner" style={{width:14,height:14}}/> Importing...</>
              : <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="17,8 12,3 7,8"/>
                    <line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                  Import {rows.length > 0 ? `${rows.length} Students` : ''}
                </>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ─── */
export default function StudentRegistry() {
  const { user } = useAuth();
  const [students, setStudents]     = useState([]);
  const [search, setSearch]         = useState('');
  const [selected, setSelected]     = useState(new Set());
  const [showAdd, setShowAdd]       = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [loading, setLoading]       = useState(true);
  const [dbError, setDbError]       = useState('');

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      query(collection(db, 'users', user.uid, 'students')),
      (snap) => {
        setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setDbError('');
        setLoading(false);
      },
      (err) => {
        console.error('Firestore listener error:', err);
        setDbError(err.message);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const filtered = students.filter(s =>
    s.name?.toLowerCase().includes(search.toLowerCase()) ||
    s.prn?.toLowerCase().includes(search.toLowerCase())
  );

  const toggleSelect = (id) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    if (selected.size === filtered.length && filtered.length > 0) setSelected(new Set());
    else setSelected(new Set(filtered.map(s => s.id)));
  };

  const deleteStudent = async (id) => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'students', id));
      toast.success('Student deleted');
    } catch (err) {
      toast.error(`Delete failed: ${err.message}`);
    }
  };

  const deleteBulk = async () => {
    try {
      const batch = writeBatch(db);
      selected.forEach(id => batch.delete(doc(db, 'users', user.uid, 'students', id)));
      await batch.commit();
      setSelected(new Set());
      toast.success(`${selected.size} students deleted`);
    } catch (err) {
      toast.error(`Bulk delete failed: ${err.message}`);
    }
  };

  const handleDeleteConfirm = async () => {
    if (deleteTarget === 'bulk') await deleteBulk();
    else await deleteStudent(deleteTarget);
    setDeleteTarget(null);
  };

  const cols = '48px 160px 1fr 130px 200px 110px';

  return (
    <div className="fade-in">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Student Registry</h1>
          <p className="page-subtitle">Manage enrollment and assignments</p>
        </div>
        <div className="header-actions">
          {selected.size > 0 && (
            <button className="btn btn-danger" onClick={() => setDeleteTarget('bulk')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3,6 5,6 21,6"/>
                <path d="M19,6l-1,14H6L5,6"/>
                <path d="M10,11v6"/><path d="M14,11v6"/>
                <path d="M9,6V4h6v2"/>
              </svg>
              Delete ({selected.size})
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => setShowImport(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17,8 12,3 7,8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
            Import CSV/Excel
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add Student
          </button>
        </div>
      </div>

      {/* DB Error banner */}
      {dbError && (
        <div style={{
          padding:'14px 18px', background:'var(--red-glow)',
          border:'1px solid rgba(239,68,68,0.3)', borderRadius:'var(--radius-sm)',
          marginBottom:20, fontSize:13, color:'var(--red)',
        }}>
          ⚠️ <strong>Firestore Error:</strong> {dbError}
          {dbError.includes('permission') && (
            <span> — Go to Firebase Console → Firestore → Rules and allow authenticated reads/writes.</span>
          )}
        </div>
      )}

      {/* Search */}
      <div className="search-bar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          placeholder="Search by name or PRN..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && (
          <button
            style={{ background:'none', border:'none', color:'var(--text3)', cursor:'pointer', fontSize:16 }}
            onClick={() => setSearch('')}
          >✕</button>
        )}
      </div>

      {/* Count */}
      {students.length > 0 && (
        <div style={{ fontSize:12, color:'var(--text3)', marginBottom:12 }}>
          Showing <strong style={{color:'var(--text2)'}}>{filtered.length}</strong> of{' '}
          <strong style={{color:'var(--text2)'}}>{students.length}</strong> students
          {selected.size > 0 && <span style={{color:'var(--purple-light)'}}> · {selected.size} selected</span>}
        </div>
      )}

      {/* Table */}
      <div className="table-container">
        {/* Header row */}
        <div className="table-header" style={{ gridTemplateColumns: cols }}>
          <div style={{ display:'flex', alignItems:'center' }}>
            <div
              className={`checkbox ${selected.size === filtered.length && filtered.length > 0 ? 'checked' : ''}`}
              onClick={toggleAll}
              title="Select all"
            >
              {selected.size === filtered.length && filtered.length > 0 && (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                  strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20,6 9,17 4,12"/>
                </svg>
              )}
            </div>
          </div>
          <div className="th">PRN / ID</div>
          <div className="th">Student Profile</div>
          <div className="th">Status</div>
          <div className="th">Assigned Topic</div>
          <div className="th">Actions</div>
        </div>

        {/* Body */}
        {loading ? (
          <div style={{ padding:60, textAlign:'center' }}>
            <div className="spinner" style={{ margin:'0 auto' }} />
            <p style={{marginTop:12, fontSize:13, color:'var(--text3)'}}>Loading students...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="table-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <p>{search ? 'No students match your search' : 'No students found in registry'}</p>
            {!search && (
              <button className="btn btn-primary btn-sm" style={{marginTop:14}}
                onClick={() => setShowAdd(true)}>
                Add First Student
              </button>
            )}
          </div>
        ) : (
          filtered.map(student => (
            <div
              key={student.id}
              className="table-row"
              style={{
                gridTemplateColumns: cols,
                background: selected.has(student.id) ? 'rgba(124,58,237,0.06)' : undefined,
                borderLeft: selected.has(student.id) ? '2px solid var(--purple)' : '2px solid transparent',
              }}
            >
              {/* Checkbox */}
              <div style={{ display:'flex', alignItems:'center' }}>
                <div
                  className={`checkbox ${selected.has(student.id) ? 'checked' : ''}`}
                  onClick={() => toggleSelect(student.id)}
                />
              </div>

              {/* PRN */}
              <div style={{ fontFamily:'monospace', fontSize:13, color:'var(--text2)' }}>
                {student.prn}
              </div>

              {/* Profile */}
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <div style={{
                  width:34, height:34, borderRadius:'50%',
                  background:'var(--purple-glow)',
                  border:'1px solid rgba(124,58,237,0.3)',
                  display:'flex', alignItems:'center', justifyContent:'center',
                  fontFamily:'var(--font-display)', fontWeight:700,
                  color:'var(--purple-light)', fontSize:13, flexShrink:0,
                }}>
                  {student.name?.[0]?.toUpperCase() || '?'}
                </div>
                <div>
                  <div style={{ fontWeight:600, fontSize:14, lineHeight:1.2 }}>{student.name}</div>
                  {student.createdAt?.toDate && (
                    <div style={{fontSize:11, color:'var(--text3)'}}>
                      Added {new Date(student.createdAt.toDate()).toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>
              </div>

              {/* Status */}
              <div>
                {student.assignedTopic
                  ? <span className="badge badge-green">Assigned</span>
                  : <span className="badge badge-amber">Pending</span>
                }
              </div>

              {/* Assigned topic */}
              <div style={{
                fontSize:13, color:'var(--text2)',
                overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                maxWidth:200,
              }}
                title={student.assignedTopic || ''}
              >
                {student.assignedTopic || <span style={{color:'var(--text3)'}}>Not assigned yet</span>}
              </div>

              {/* Actions */}
              <div>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => setDeleteTarget(student.id)}
                  title="Delete student"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3,6 5,6 21,6"/>
                    <path d="M19,6l-1,14H6L5,6"/>
                    <path d="M9,6V4h6v2"/>
                  </svg>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modals */}
      {showAdd && <AddStudentModal onClose={() => setShowAdd(false)} />}
      {showImport && <ImportModal onClose={() => setShowImport(false)} />}
      {deleteTarget && (
        <ConfirmModal
          title={deleteTarget === 'bulk'
            ? `Delete ${selected.size} Students?`
            : 'Delete Student?'
          }
          message={deleteTarget === 'bulk'
            ? `This will permanently remove ${selected.size} selected students from the registry.`
            : 'This will permanently remove this student from the registry.'
          }
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
