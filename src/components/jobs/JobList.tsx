import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Search,
  Plus,
  Filter,
  RefreshCw,
} from 'lucide-react';
import type { ServiceJobSummary } from '../../types/index.ts';
import { formatPhoneDisplay } from '../../utils/phone.ts';

interface JobListProps {
  onSelectJob: (jobId: string) => void;
  onNewJob: () => void;
}

export const JobList: React.FC<JobListProps> = ({ onSelectJob, onNewJob }) => {
  const [jobs, setJobs] = useState<ServiceJobSummary[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(false);

  const fetchJobs = async (searchQuery = search, status = statusFilter, priority = priorityFilter) => {
    setIsLoading(true);
    try {
      if (window.electronAPI?.jobs?.list) {
        const res = await window.electronAPI.jobs.list({
          search: searchQuery,
          status,
          priority,
          limit: 100,
        });
        if (res.success && res.data) {
          const jobsList = Array.isArray(res.data.jobs)
            ? res.data.jobs
            : Array.isArray(res.data)
            ? res.data
            : [];
          setJobs(jobsList);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [statusFilter, priorityFilter]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    fetchJobs(val, statusFilter, priorityFilter);
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'RECEIVED': return 'badge-info';
      case 'WAITING_FOR_INSPECTION':
      case 'UNDER_INSPECTION': return 'badge-warning';
      case 'DIAGNOSIS_COMPLETED':
      case 'WAITING_FOR_APPROVAL': return 'badge-warning';
      case 'APPROVED_IN_PROGRESS':
      case 'UNDER_REPAIR':
      case 'WAITING_FOR_PARTS': return 'badge-info';
      case 'REPAIR_COMPLETED':
      case 'READY_FOR_DELIVERY':
      case 'DELIVERED': return 'badge-success';
      case 'UNREPAIRABLE':
      case 'CANCELLED': return 'badge-danger';
      default: return 'badge-info';
    }
  };

  return (
    <div className="w-full flex flex-col pb-6">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
          paddingBottom: '14px',
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        <div>
          <h1 style={{ fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Wrench size={20} color="var(--brand-primary)" />
            <span>Service Jobs Management</span>
          </h1>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Live intake queue, inspection status, priority tracking, and repair dispatch
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-secondary"
            onClick={() => fetchJobs(search, statusFilter, priorityFilter)}
            disabled={isLoading}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            className="btn btn-primary"
            onClick={onNewJob}
          >
            <Plus size={14} />
            <span>New Service Job (Intake)</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
        {/* Search */}
        <div
          className="search-box"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: '6px 12px',
            minWidth: 'min(100%, 240px)',
            flex: 1,
          }}
        >
          <Search size={14} color="var(--text-dim)" />
          <input
            type="text"
            className="search-input"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search Job ID, customer, phone, serial #..."
            style={{ border: 'none', background: 'transparent', padding: 0, outline: 'none', boxShadow: 'none', width: '100%' }}
          />
          {search && (
            <button
              onClick={() => handleSearchChange('')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--bg-surface)', padding: '3px', borderRadius: '6px', border: '1px solid var(--border-color)', flexWrap: 'wrap' }}>
          {[
            { key: 'ALL', label: 'All Jobs' },
            { key: 'RECEIVED', label: 'Intake' },
            { key: 'UNDER_INSPECTION', label: 'Inspecting' },
            { key: 'WAITING_FOR_APPROVAL', label: 'Awaiting Approval' },
            { key: 'UNDER_REPAIR', label: 'In Repair' },
            { key: 'READY_FOR_DELIVERY', label: 'Ready for Pickup' },
            { key: 'DELIVERED', label: 'Delivered' },
          ].map((st) => (
            <button
              key={st.key}
              onClick={() => setStatusFilter(st.key)}
              style={{
                padding: '4px 10px',
                borderRadius: '4px',
                border: 'none',
                backgroundColor: statusFilter === st.key ? 'var(--brand-primary)' : 'transparent',
                color: statusFilter === st.key ? '#ffffff' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: statusFilter === st.key ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.12s ease',
              }}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Priority Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
          <Filter size={12} />
          <span>Priority:</span>
          <select
            className="input-field"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{ padding: '4px 8px', fontSize: '11px', width: 'auto' }}
          >
            <option value="ALL">All Priorities</option>
            <option value="NORMAL">Normal</option>
            <option value="URGENT">Urgent</option>
            <option value="CRITICAL">Critical</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {/* Jobs Table */}
      <div className="hidden md:block card" style={{ padding: 0, overflow: 'hidden', flex: 1 }}>
        <table className="ktech-table">
          <thead>
            <tr>
              <th>Job ID</th>
              <th>Customer</th>
              <th>Equipment / Device</th>
              <th>Category</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Reported Complaint</th>
              <th>Assigned Technician</th>
              <th>Created Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {(jobs || []).length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>
                  {isLoading ? 'Loading service jobs...' : 'No service jobs matching the selected criteria.'}
                </td>
              </tr>
            ) : (
              (jobs || []).map((job) => (
                <tr
                  key={job.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectJob(job.id)}
                >
                  <td>
                    <strong style={{ color: 'var(--brand-primary)', fontFamily: 'var(--font-mono)' }}>
                      {job.jobNumber}
                    </strong>
                  </td>
                  <td>
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{job.customerName}</span>
                      <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>{formatPhoneDisplay(job.customerPhone)}</div>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-info" style={{ fontSize: '9px', marginRight: '4px' }}>
                      {job.equipmentType}
                    </span>
                    <span>{job.deviceBrand} {job.deviceModel}</span>
                    {job.deviceSerial && (
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', marginLeft: '4px', fontFamily: 'var(--font-mono)' }}>
                        ({job.deviceSerial})
                      </span>
                    )}
                  </td>
                  <td>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{job.serviceCategory}</span>
                  </td>
                  <td>
                    <span className={`badge ${getStatusBadge(job.currentStatus)}`}>
                      {job.currentStatus}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${job.priority === 'URGENT' || job.priority === 'CRITICAL' ? 'badge-danger' : 'badge-info'}`}>
                      {job.priority}
                    </span>
                  </td>
                  <td style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {job.reportedIssue}
                  </td>
                  <td>
                    {job.technicianName || <span style={{ color: 'var(--text-dim)' }}>Unassigned Pool</span>}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                    {new Date(job.createdAt).toLocaleDateString()}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => onSelectJob(job.id)}
                      style={{ padding: '3px 8px', fontSize: '11px' }}
                    >
                      Open Detail
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Job Cards View (Native Mobile App Experience) */}
      <div className="md:hidden flex flex-col gap-2.5">
        {(jobs || []).length === 0 ? (
          <div className="card p-6 text-center text-sm text-[#676767] dark:text-[#a0a0a0]">
            {isLoading ? 'Loading service jobs...' : 'No service jobs matching the selected criteria.'}
          </div>
        ) : (
          (jobs || []).map((job) => (
            <div
              key={job.id}
              onClick={() => onSelectJob(job.id)}
              className="card card-interactive p-3.5 flex flex-col gap-2 cursor-pointer active:scale-98 transition-all"
              style={{ minHeight: '44px' }}
            >
              {/* Header: Job # + Badges */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-sm text-[#10a37f]">
                  {job.jobNumber}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`badge ${getStatusBadge(job.currentStatus)} text-[10px]`}>
                    {job.currentStatus.replace(/_/g, ' ')}
                  </span>
                  {(job.priority === 'URGENT' || job.priority === 'CRITICAL') && (
                    <span className="badge badge-danger text-[10px]">
                      {job.priority}
                    </span>
                  )}
                </div>
              </div>

              {/* Customer & Equipment */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-[#0d0d0d] dark:text-[#ececec] truncate">
                    {job.customerName}
                  </div>
                  <div className="text-[11px] text-[#676767] dark:text-[#a0a0a0] truncate mt-0.5">
                    <span className="font-medium text-[#10a37f] mr-1">[{job.equipmentType}]</span>
                    {job.deviceBrand} {job.deviceModel}
                  </div>
                </div>
                <div className="text-[10px] text-right text-[#676767] dark:text-[#a0a0a0] font-mono shrink-0">
                  {new Date(job.createdAt).toLocaleDateString()}
                </div>
              </div>

              {/* Issue Description */}
              {job.reportedIssue && (
                <div className="text-[11.5px] text-[#4b5563] dark:text-[#b4b4b4] line-clamp-2 bg-black/5 dark:bg-white/5 rounded-md px-2 py-1">
                  {job.reportedIssue}
                </div>
              )}

              {/* Footer info: Tech & Call to Action */}
              <div className="flex items-center justify-between text-[10.5px] text-[#676767] dark:text-[#a0a0a0] pt-1 border-t border-black/5 dark:border-white/5">
                <span>Tech: <strong className="text-[#0d0d0d] dark:text-[#ececec]">{job.technicianName || 'Unassigned'}</strong></span>
                <span className="text-[#10a37f] font-semibold flex items-center gap-0.5">
                  View Job &rarr;
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
