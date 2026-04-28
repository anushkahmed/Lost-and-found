// src/pages/SearchPage.js — Feature 2: Search & Filter
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const CATEGORIES = ['', 'Electronics', 'Clothing', 'Documents', 'Accessories', 'Keys', 'Bags', 'Other'];
const STATUSES   = ['', 'found', 'claimed', 'returned', 'expired'];
const COLOURS    = ['', 'Black', 'White', 'Blue', 'Red', 'Green', 'Yellow', 'Brown', 'Grey', 'Silver'];

const CATEGORY_ICON = {
  Electronics:'📱', Clothing:'👕', Documents:'📄',
  Accessories:'👓', Keys:'🔑', Bags:'🎒', Other:'📦'
};
const STATUS_STYLE = {
  found:    { bg:'rgba(16,185,129,0.15)',  color:'#34d399' },
  claimed:  { bg:'rgba(245,158,11,0.15)',  color:'#fbbf24' },
  returned: { bg:'rgba(99,102,241,0.15)',  color:'#818cf8' },
  expired:  { bg:'rgba(239,68,68,0.15)',   color:'#f87171' },
};

export default function SearchPage() {
  const [items,    setItems]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [pages,    setPages]    = useState(1);
  const [page,     setPage]     = useState(1);
  const [loading,  setLoading]  = useState(false);

  // Filter state — all dynamic, no hardcoded values
  const [filters, setFilters] = useState({
    search: '', category: '', colour: '', location: '', date: '', status: ''
  });

  // Modal for item detail
  const [selected, setSelected] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimDesc, setClaimDesc] = useState('');
  const [claimMsg,  setClaimMsg]  = useState('');

  const fetchItems = useCallback(async (currentPage = 1) => {
    setLoading(true);
    try {
      // Build query string from filters — only include non-empty values
      const params = new URLSearchParams({ page: currentPage, limit: 9 });
      Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v); });

      const { data } = await axios.get(`/api/items?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
      setPages(data.pages);
      setPage(currentPage);
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Fetch on mount and when filters change (debounced via useEffect)
  useEffect(() => {
    const timeout = setTimeout(() => fetchItems(1), 400);
    return () => clearTimeout(timeout);
  }, [filters]);

  const handleFilter = e => {
    setFilters({ ...filters, [e.target.name]: e.target.value });
  };

  const clearFilters = () => {
    setFilters({ search:'', category:'', colour:'', location:'', date:'', status:'' });
  };

  const submitClaim = async () => {
    if (!claimDesc.trim()) return;
    setClaiming(true);
    try {
      await axios.post('/api/claims', { itemId: selected._id, description: claimDesc });
      setClaimMsg('✅ Claim submitted! The admin will review it.');
      setClaimDesc('');
    } catch (err) {
      setClaimMsg('❌ ' + (err.response?.data?.message || 'Failed to submit claim'));
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.topBar}>
        <div>
          <h1 style={styles.h1}>Search & Filter Items</h1>
          <p style={styles.sub}>
            Querying <strong style={{ color:'#818cf8' }}>{total}</strong> items from MongoDB
            {' '}<code style={styles.code}>GET /api/items?{Object.entries(filters).filter(([,v])=>v).map(([k,v])=>`${k}=${v}`).join('&') || '...'}</code>
          </p>
        </div>
      </div>

      {/* ── Filter Panel ── */}
      <div style={styles.filterPanel}>
        {/* Text search */}
        <div style={styles.searchRow}>
          <input
            name="search" value={filters.search} onChange={handleFilter}
            style={{ ...styles.input, flex:1 }}
            placeholder="🔍  Search by name, description, location..."
          />
          <button style={styles.btnGhost} onClick={clearFilters}>✕ Clear</button>
        </div>

        {/* Dropdown filters */}
        <div style={styles.filterRow}>
          {[
            { name:'category', label:'Category', options: CATEGORIES },
            { name:'colour',   label:'Colour',   options: COLOURS    },
            { name:'status',   label:'Status',   options: STATUSES   },
          ].map(f => (
            <div key={f.name} style={styles.filterGroup}>
              <label style={styles.filterLabel}>{f.label}</label>
              <select name={f.name} value={filters[f.name]} onChange={handleFilter} style={styles.select}>
                {f.options.map(o => (
                  <option key={o} value={o}>{o || `All ${f.label}s`}</option>
                ))}
              </select>
            </div>
          ))}

          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Location</label>
            <input name="location" value={filters.location} onChange={handleFilter}
              style={styles.select} placeholder="e.g. Library" />
          </div>

          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Date</label>
            <input name="date" type="date" value={filters.date} onChange={handleFilter}
              style={styles.select} />
          </div>
        </div>
      </div>

      {/* ── Results ── */}
      {loading
        ? <div style={styles.loading}>Searching MongoDB...</div>
        : items.length === 0
          ? <div style={styles.empty}>No items found matching your filters.</div>
          : (
            <div style={styles.itemsGrid}>
              {items.map(item => (
                <div key={item._id} style={styles.itemCard} onClick={() => { setSelected(item); setClaimMsg(''); }}>
                  <div style={{ ...styles.itemImg, background:'rgba(99,102,241,0.07)' }}>
                    {CATEGORY_ICON[item.category] || '📦'}
                  </div>
                  <div style={styles.itemBody}>
                    <div style={styles.itemName}>{item.name}</div>
                    <div style={styles.itemMeta}>
                      📂 {item.category}
                      {item.colour && <> · 🎨 {item.colour}</>}<br />
                      📍 {item.foundLocation}<br />
                      📅 {new Date(item.date).toLocaleDateString()}
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              ))}
            </div>
          )
      }

      {/* Pagination */}
      {pages > 1 && (
        <div style={styles.pagination}>
          {Array.from({ length: pages }, (_, i) => i + 1).map(p => (
            <button key={p} style={{ ...styles.pageBtn, ...(p === page ? styles.pageBtnActive : {}) }}
              onClick={() => fetchItems(p)}>{p}</button>
          ))}
        </div>
      )}

      {/* ── Item Detail Modal ── */}
      {selected && (
        <div style={styles.overlay} onClick={() => setSelected(null)}>
          <div style={styles.modal} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <span style={{ fontSize:32 }}>{CATEGORY_ICON[selected.category] || '📦'}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:16, fontWeight:600 }}>{selected.name}</div>
                <StatusBadge status={selected.status} />
              </div>
              <button onClick={() => setSelected(null)} style={styles.closeBtn}>✕</button>
            </div>

            <div style={styles.modalGrid}>
              {[
                ['Category',    selected.category],
                ['Colour',      selected.colour || '—'],
                ['Brand',       selected.brand  || '—'],
                ['Found at',    selected.foundLocation],
                ['Date found',  new Date(selected.date).toLocaleDateString()],
                ['Stored at',   selected.storageLocation || 'Security Office'],
                ['Posted by',   selected.postedBy?.name || '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <div style={styles.detailLabel}>{label}</div>
                  <div style={styles.detailValue}>{value}</div>
                </div>
              ))}
            </div>

            {selected.description && (
              <div style={styles.descBox}>
                <div style={styles.detailLabel}>Description</div>
                <div style={{ fontSize:13, color:'#cbd5e1', lineHeight:1.6, marginTop:4 }}>{selected.description}</div>
              </div>
            )}

            {/* Show uploaded images if any */}
            {selected.images && selected.images.length > 0 && (
              <div style={{ marginTop:12 }}>
                <div style={styles.detailLabel}>Photos</div>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:6 }}>
                  {selected.images.map((img, i) => (
                    <img key={i} src={`http://localhost:5000/${img}`} alt={`item-${i}`}
                      style={{ width:80, height:80, objectFit:'cover', borderRadius:8,
                        border:'1px solid rgba(255,255,255,0.1)' }} />
                  ))}
                </div>
              </div>
            )}

            {/* Claim form — only show if status is "found" */}
            {selected.status === 'found' && (
              <div style={styles.claimSection}>
                <div style={styles.detailLabel}>Submit a Claim</div>
                <textarea
                  value={claimDesc} onChange={e => setClaimDesc(e.target.value)}
                  style={{ ...styles.input, marginTop:8, height:70, resize:'vertical' }}
                  placeholder="Describe proof of ownership (contents, serial number, distinguishing marks...)"
                />
                {claimMsg && <div style={{ fontSize:12, marginTop:6, color: claimMsg.startsWith('✅') ? '#34d399' : '#f87171' }}>{claimMsg}</div>}
                <button style={{ ...styles.btnPrimary, marginTop:10, width:'100%' }}
                  onClick={submitClaim} disabled={claiming}>
                  {claiming ? 'Submitting...' : '📨 Submit Claim'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.found;
  return (
    <span style={{ display:'inline-block', padding:'2px 8px', borderRadius:4, fontSize:10,
      fontWeight:600, textTransform:'uppercase', background:s.bg, color:s.color, marginTop:6 }}>
      {status}
    </span>
  );
}

const styles = {
  page:        { padding:24 },
  topBar:      { marginBottom:16 },
  h1:          { fontSize:19, fontWeight:600, color:'#e2e8f0', marginBottom:4 },
  sub:         { fontSize:12, color:'#94a3b8' },
  code:        { background:'#262b3d', padding:'2px 6px', borderRadius:4, fontSize:11, color:'#818cf8' },
  filterPanel: { background:'#1e2130', border:'1px solid rgba(255,255,255,0.08)', borderRadius:12, padding:16, marginBottom:20 },
  searchRow:   { display:'flex', gap:10, marginBottom:12 },
  filterRow:   { display:'flex', gap:12, flexWrap:'wrap', alignItems:'flex-end' },
  filterGroup: { display:'flex', flexDirection:'column', gap:4 },
  filterLabel: { fontSize:10, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.4px' },
  input:       { background:'#262b3d', border:'1px solid rgba(255,255,255,0.08)', borderRadius:7, padding:'9px 12px', color:'#e2e8f0', fontSize:13, outline:'none', width:'100%', boxSizing:'border-box' },
  select:      { background:'#262b3d', border:'1px solid rgba(255,255,255,0.08)', borderRadius:7, padding:'7px 10px', color:'#e2e8f0', fontSize:12, outline:'none' },
  btnGhost:    { background:'#262b3d', color:'#94a3b8', border:'1px solid rgba(255,255,255,0.08)', borderRadius:7, padding:'9px 14px', fontSize:12, cursor:'pointer', whiteSpace:'nowrap' },
  loading:     { textAlign:'center', color:'#818cf8', padding:40, fontSize:14 },
  empty:       { textAlign:'center', color:'#94a3b8', padding:60, fontSize:14 },
  itemsGrid:   { display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14 },
  itemCard:    { background:'#1e2130', border:'1px solid rgba(255,255,255,0.08)', borderRadius:10, overflow:'hidden', cursor:'pointer', transition:'border-color 0.15s' },
  itemImg:     { height:90, display:'flex', alignItems:'center', justifyContent:'center', fontSize:32 },
  itemBody:    { padding:'12px 14px' },
  itemName:    { fontSize:13, fontWeight:600, color:'#e2e8f0', marginBottom:4 },
  itemMeta:    { fontSize:11, color:'#94a3b8', lineHeight:1.7 },
  pagination:  { display:'flex', gap:6, marginTop:20, justifyContent:'center' },
  pageBtn:     { background:'#262b3d', border:'1px solid rgba(255,255,255,0.08)', color:'#94a3b8', borderRadius:6, padding:'6px 12px', cursor:'pointer', fontSize:13 },
  pageBtnActive:{ background:'#6366f1', color:'white', borderColor:'#6366f1' },
  // Modal
  overlay:     { position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:16 },
  modal:       { background:'#1e2130', border:'1px solid rgba(255,255,255,0.1)', borderRadius:16, padding:24, width:'100%', maxWidth:500, maxHeight:'90vh', overflowY:'auto' },
  modalHeader: { display:'flex', gap:14, alignItems:'flex-start', marginBottom:20 },
  modalGrid:   { display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, marginBottom:16 },
  detailLabel: { fontSize:10, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.4px' },
  detailValue: { fontSize:13, color:'#e2e8f0', marginTop:3 },
  descBox:     { background:'#262b3d', borderRadius:8, padding:12, marginBottom:16 },
  claimSection:{ borderTop:'1px solid rgba(255,255,255,0.06)', paddingTop:16, marginTop:4 },
  btnPrimary:  { background:'#6366f1', color:'white', border:'none', borderRadius:8, padding:10, fontSize:13, fontWeight:500, cursor:'pointer' },
  closeBtn:    { background:'none', border:'none', color:'#94a3b8', fontSize:18, cursor:'pointer', padding:4 },
};
