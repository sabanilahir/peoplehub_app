'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Save,
  X,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { WARNING_LEVELS, AUTO_RULE_LABELS } from '@/lib/warningRulesSeed';

const LEVEL_TABS = [
  { key: 'ALL', label: 'Semua Level' },
  { key: 'TEGURAN', label: 'Teguran (Pasal 39)' },
  { key: 'SP1', label: 'SP 1 (Pasal 40.1)' },
  { key: 'SP2', label: 'SP 2 (Pasal 40.2)' },
  { key: 'SP3', label: 'SP 3 (Pasal 40.3)' },
  { key: 'SPPT', label: 'SPPT (Pasal 40.4)' },
];

const LEVEL_BADGE_MAP = {
  TEGURAN: 'bg-sky-50 text-sky-700 border-sky-200',
  SP1: 'bg-amber-50 text-amber-700 border-amber-200',
  SP2: 'bg-orange-50 text-orange-700 border-orange-200',
  SP3: 'bg-red-50 text-red-700 border-red-200',
  SPPT: 'bg-purple-50 text-purple-700 border-purple-200',
};

const EMPTY_FORM = {
  id: null,
  code: '',
  level: 'SP1',
  pasal: 'Pasal 40 Ayat 1',
  title: '',
  description: '',
  validityMonths: 6,
  autoRuleKey: '',
  active: true,
};

export default function DisciplinaryRulesPage() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [activeTab, setActiveTab] = useState('ALL');
  const [search, setSearch] = useState('');

  // Bulk validity updater per level
  const [bulkLevel, setBulkLevel] = useState('TEGURAN');
  const [bulkMonths, setBulkMonths] = useState(3);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const fetchRules = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/disciplinary/rules');
      if (!res.ok) throw new Error('Gagal memuat aturan surat peringatan');
      const data = await res.json();
      setRules(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  useEffect(() => {
    const lvlInfo = WARNING_LEVELS[bulkLevel];
    if (lvlInfo) setBulkMonths(lvlInfo.defaultValidityMonths);
  }, [bulkLevel]);

  const countsByLevel = useMemo(() => {
    const counts = { ALL: rules.length, TEGURAN: 0, SP1: 0, SP2: 0, SP3: 0, SPPT: 0 };
    for (const r of rules) {
      if (counts[r.level] !== undefined) counts[r.level] += 1;
    }
    return counts;
  }, [rules]);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (activeTab !== 'ALL' && r.level !== activeTab) return false;
      if (!q) return true;
      return (
        r.code?.toLowerCase().includes(q) ||
        r.title?.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        r.pasal?.toLowerCase().includes(q)
      );
    });
  }, [rules, activeTab, search]);

  const handleBulkValidity = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/disciplinary/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'bulkValidity',
          level: bulkLevel,
          validityMonths: Number(bulkMonths),
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Gagal memperbarui masa berlaku');
      }
      await fetchRules();
      showToast(`Masa berlaku semua aturan ${bulkLevel} diubah menjadi ${bulkMonths} bulan.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openCreateModal = () => {
    const defaultLevel = activeTab === 'ALL' ? 'SP1' : activeTab;
    const lvlMeta = WARNING_LEVELS[defaultLevel] || WARNING_LEVELS.SP1;
    setForm({
      ...EMPTY_FORM,
      level: defaultLevel,
      pasal: lvlMeta.pasal,
      validityMonths: lvlMeta.defaultValidityMonths,
    });
    setModalOpen(true);
  };

  const openEditModal = (rule) => {
    setForm({
      id: rule.id,
      code: rule.code,
      level: rule.level,
      pasal: rule.pasal,
      title: rule.title,
      description: rule.description,
      validityMonths: rule.validityMonths,
      autoRuleKey: rule.autoRuleKey || '',
      active: rule.active,
    });
    setModalOpen(true);
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch('/api/disciplinary/rules', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          validityMonths: Number(form.validityMonths),
          autoRuleKey: form.autoRuleKey || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Gagal menyimpan aturan');
      }
      setModalOpen(false);
      await fetchRules();
      showToast(isEdit ? 'Aturan berhasil diperbarui.' : 'Aturan baru berhasil ditambahkan.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule) => {
    try {
      const res = await fetch('/api/disciplinary/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rule.id, active: !rule.active }),
      });
      if (!res.ok) throw new Error('Gagal mengubah status aturan');
      setRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r))
      );
      showToast(`Aturan ${rule.code} ${!rule.active ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRule = async (rule) => {
    if (!window.confirm(`Hapus aturan ${rule.code} (${rule.title})?`)) return;
    try {
      const res = await fetch(`/api/disciplinary/rules?id=${rule.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus aturan');
      setRules((prev) => prev.filter((r) => r.id !== rule.id));
      showToast(`Aturan ${rule.code} dihapus.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 w-full px-6 py-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 uppercase tracking-wider mb-1">
            <ShieldAlert className="w-4 h-4" />
            <span>Disiplin & Surat Peringatan</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            Setting Aturan Surat Peringatan (Pasal 39 &amp; 40)
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Kelola daftar pelanggaran, masa berlaku sanksi, dan aturan deteksi otomatis sesuai Peraturan Perusahaan.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/hr/disciplinary/warnings"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
          >
            <span>Penerbitan SP</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Aturan</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Bulk Validity Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6 shadow-sm">
        <form
          onSubmit={handleBulkValidity}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Pengaturan Massal Masa Berlaku Sanksi
              </h2>
              <p className="text-xs text-gray-500">
                Ubah masa berlaku (bulan) untuk seluruh aturan pada level tertentu sekaligus (default: Teguran 3 bln, SP1/SP2/SP3/SPPT 6 bln).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={bulkLevel}
              onChange={(e) => setBulkLevel(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {Object.entries(WARNING_LEVELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label} ({v.pasal})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={36}
                value={bulkMonths}
                onChange={(e) => setBulkMonths(e.target.value)}
                className="w-20 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <span className="text-sm text-gray-600">bulan</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50 transition"
            >
              <Save className="w-4 h-4" />
              <span>Terapkan ke Level</span>
            </button>
          </div>
        </form>
      </div>

      {/* Tabs + Search */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {LEVEL_TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] ${
                      active ? 'bg-indigo-500 text-white' : 'bg-white text-gray-600'
                    }`}
                  >
                    {countsByLevel[tab.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, pasal, atau pelanggaran..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Rules Table */}
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-500">Memuat aturan pelanggaran...</div>
        ) : filteredRules.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">
            Tidak ada aturan yang sesuai dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  <th className="py-3 px-4 w-28">Kode</th>
                  <th className="py-3 px-4 w-28">Level</th>
                  <th className="py-3 px-4 w-36">Pasal</th>
                  <th className="py-3 px-4">Pelanggaran &amp; Deskripsi</th>
                  <th className="py-3 px-4 w-32">Masa Berlaku</th>
                  <th className="py-3 px-4 w-44">Deteksi Otomatis</th>
                  <th className="py-3 px-4 w-24 text-center">Status</th>
                  <th className="py-3 px-4 w-28 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredRules.map((rule) => (
                  <tr
                    key={rule.id}
                    className={`hover:bg-gray-50/80 transition ${!rule.active ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-800">
                      {rule.code}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          LEVEL_BADGE_MAP[rule.level] || 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        {rule.level}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">{rule.pasal}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-gray-900">{rule.title}</div>
                      <div className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                        {rule.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-gray-700">
                      {rule.validityMonths} bulan
                    </td>
                    <td className="py-3 px-4">
                      {rule.autoRuleKey ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-medium">
                          <Zap className="w-3 h-3" />
                          {AUTO_RULE_LABELS[rule.autoRuleKey] || rule.autoRuleKey}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Manual HR/Atasan</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleToggleActive(rule)}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          rule.active
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {rule.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEditModal(rule)}
                          title="Edit aturan"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRule(rule)}
                          title="Hapus aturan"
                          className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                {form.id ? `Edit Aturan ${form.code}` : 'Tambah Aturan Surat Peringatan'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Kode Aturan
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(form.id)}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="cth: SP1-43"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Level Sanksi
                  </label>
                  <select
                    value={form.level}
                    onChange={(e) => {
                      const lvl = e.target.value;
                      const meta = WARNING_LEVELS[lvl];
                      setForm({
                        ...form,
                        level: lvl,
                        pasal: meta ? meta.pasal : form.pasal,
                        validityMonths: meta ? meta.defaultValidityMonths : form.validityMonths,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {Object.entries(WARNING_LEVELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Referensi Pasal
                  </label>
                  <input
                    type="text"
                    required
                    value={form.pasal}
                    onChange={(e) => setForm({ ...form, pasal: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Masa Berlaku (Bulan)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={36}
                    required
                    value={form.validityMonths}
                    onChange={(e) => setForm({ ...form, validityMonths: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Judul Pelanggaran
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ringkasan jenis pelanggaran"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Deskripsi Lengkap (Sesuai PP)
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Trigger Otomatis Absensi (Opsional)
                  </label>
                  <select
                    value={form.autoRuleKey}
                    onChange={(e) => setForm({ ...form, autoRuleKey: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Manual (Tanpa Trigger Otomatis)</option>
                    {Object.entries(AUTO_RULE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-sm text-gray-700 mt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Aturan Aktif</span>
                </label>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Aturan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
