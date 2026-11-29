import { useState } from 'react';
import { Check, Copy, ExternalLink, Plus, X } from 'lucide-react';
import { apiFetch, formatGhs } from '../api';

export default function GroupNetworkView({ customer, groups, onGroupAdded, onGroupUpdated }) {
  const [showForm, setShowForm] = useState(false);
  const [filterPlatform, setFilterPlatform] = useState('All');
  const [groupName, setGroupName] = useState('');
  const [platform, setPlatform] = useState('WhatsApp');
  const [adminName, setAdminName] = useState('');
  const [adminMomo, setAdminMomo] = useState('');
  const [memberCount, setMemberCount] = useState('1200');
  const [payoutType, setPayoutType] = useState('cpc');
  const [rateValue, setRateValue] = useState('0.80');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  async function handleAddGroup(e) {
    e.preventDefault();
    if (!groupName.trim() || !customer) return;
    setSaving(true);
    try {
      const rate = Number(rateValue || 0);
      const created = await apiFetch('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          groupName,
          platform,
          adminName,
          adminMomo,
          memberCount: Number(memberCount || 0),
          payoutModel:
            payoutType === 'cpc'
              ? `Per Click (${formatGhs(rate)})`
              : `Flat Post (${formatGhs(rate)})`,
          rateGhs: payoutType === 'cpc' ? rate : 0,
          flatFeeGhs: payoutType === 'flat' ? rate : 0,
        }),
      });
      onGroupAdded(created);
      setGroupName('');
      setAdminName('');
      setAdminMomo('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  }

  async function togglePaid(group) {
    const updated = await apiFetch(`/api/groups/${group.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ paidOut: !group.paidOut }),
    });
    onGroupUpdated(updated);
  }

  function copyLink(group) {
    const url = `${window.location.origin}/go/${group.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(group.id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  function calcPayout(g) {
    if (g.flatFeeGhs > 0) return g.flatFeeGhs;
    return Number(g.clicks || 0) * Number(g.rateGhs || 0);
  }

  const filteredGroups =
    filterPlatform === 'All' ? groups : groups.filter((g) => g.platform === filterPlatform);

  const totalClicks = groups.reduce((s, g) => s + Number(g.clicks || 0), 0);
  const totalLeads = groups.reduce((s, g) => s + Number(g.leads || 0), 0);
  const unpaidTotal = groups
    .filter((g) => !g.paidOut)
    .reduce((s, g) => s + calcPayout(g), 0);

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'WhatsApp', 'Telegram', 'Facebook Group'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setFilterPlatform(p)}
              className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filterPlatform === p
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
        >
          {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showForm ? 'Close Form' : 'New Group Link'}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Groups</div>
          <div className="text-xl font-bold text-slate-900 mt-1 font-mono">{groups.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Group Clicks</div>
          <div className="text-xl font-bold text-slate-900 mt-1 font-mono">{totalClicks}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Group Leads</div>
          <div className="text-xl font-bold text-emerald-600 mt-1 font-mono">{totalLeads}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Unpaid MoMo Due</div>
          <div className="text-xl font-bold text-amber-600 mt-1 font-mono">{formatGhs(unpaidTotal)}</div>
        </div>
      </div>

      {/* Collapsible Add Group Form */}
      {showForm && (
        <form
          onSubmit={handleAddGroup}
          className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Group Name</label>
            <input
              type="text"
              required
              placeholder="e.g. East Legon Plugs"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="WhatsApp">WhatsApp</option>
              <option value="Telegram">Telegram</option>
              <option value="Facebook Group">Facebook Group</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Admin Name</label>
            <input
              type="text"
              placeholder="e.g. Kofi Mensah"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Admin MoMo</label>
            <input
              type="text"
              placeholder="024-xxx-xxxx"
              value={adminMomo}
              onChange={(e) => setAdminMomo(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Members</label>
            <input
              type="number"
              value={memberCount}
              onChange={(e) => setMemberCount(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payout Model</label>
            <select
              value={payoutType}
              onChange={(e) => setPayoutType(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="cpc">Per Verified Click (GHS)</option>
              <option value="flat">Flat Fee Per Post (GHS)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {payoutType === 'cpc' ? 'Rate / Click (₵)' : 'Flat Fee (₵)'}
            </label>
            <input
              type="number"
              step="0.1"
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full text-sm font-semibold px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
            >
              {saving ? 'Creating...' : 'Generate Tracking Link'}
            </button>
          </div>
        </form>
      )}

      {/* Group Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Group & Admin</th>
                <th className="py-3 px-4">Tracking Link</th>
                <th className="py-3 px-4 text-right">Clicks</th>
                <th className="py-3 px-4 text-right">Leads</th>
                <th className="py-3 px-4 text-right">MoMo Owed</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredGroups.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{g.groupName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {g.platform} · {g.adminName} ({g.adminMomo || 'No MoMo'}) ·{' '}
                      {g.memberCount.toLocaleString()} members
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <code className="text-xs bg-slate-100 px-2 py-1 rounded-md text-slate-700 font-mono">
                        /go/{g.slug}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyLink(g)}
                        title="Copy full tracking URL"
                        className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {copiedId === g.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <a
                        href={`/go/${g.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Test redirect"
                        className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {g.clicks}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-600">
                    {g.leads}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    <div>{formatGhs(calcPayout(g))}</div>
                    <div className="text-[10px] text-slate-400">{g.payoutModel}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => togglePaid(g)}
                      className={`text-xs font-medium px-3 py-1 rounded-lg border transition-colors cursor-pointer ${
                        g.paidOut
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {g.paidOut ? 'Paid' : 'Mark Paid'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
