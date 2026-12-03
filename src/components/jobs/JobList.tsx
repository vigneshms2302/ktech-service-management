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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3.5 border-b border-[var(--border-color)]">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--text-main)]">
            <Wrench size={20} color="var(--brand-primary)" className="shrink-0" />
            <span className="truncate">Service Jobs Management</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate sm:whitespace-normal">
            Live intake queue, inspection status, priority tracking, and repair dispatch
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            className="btn btn-secondary flex-1 sm:flex-initial justify-center"
            onClick={() => fetchJobs(search, statusFilter, priorityFilter)}
            disabled={isLoading}
            style={{ minHeight: '38px' }}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            className="btn btn-primary flex-1 sm:flex-initial justify-center"
            onClick={onNewJob}
            style={{ minHeight: '38px' }}
          >
            <Plus size={14} />
            <span className="sm:inline hidden">New Service Job (Intake)</span>
            <span className="sm:hidden inline">New Job</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 mb-4">
        {/* Top row: Search + Priority */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
          {/* Search */}
          <div
            className="search-box flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border-color)] rounded-md px-3 py-1.5 flex-1 min-w-0"
            style={{ minHeight: '38px' }}
          >
            <Search size={14} color="var(--text-dim)" className="shrink-0" />
            <input
              type="text"
              className="search-input bg-transparent border-none p-0 outline-none w-full text-xs text-[var(--text-main)]"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search Job ID, customer, phone, serial #..."
            />
            {search && (
              <button
                onClick={() => handleSearchChange('')}
                className="bg-transparent border-none text-[var(--text-dim)] cursor-pointer text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Priority Filter */}
          <div className="flex items-center justify-between sm:justify-start gap-2 text-xs text-[var(--text-muted)] bg-[var(--bg-surface)] sm:bg-transparent px-3 py-1 sm:p-0 rounded-md border sm:border-0 border-[var(--border-color)]" style={{ minHeight: '38px' }}>
            <div className="flex items-center gap-1.5 shrink-0">
              <Filter size={12} />
              <span>Priority:</span>
            </div>
            <select
              className="input-field text-xs py-1 px-2 rounded border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-main)]"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">All Priorities</option>
              <option value="NORMAL">Normal</option>
              <option value="URGENT">Urgent</option>
              <option value="CRITICAL">Critical</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        {/* Status Filter Pills (Horizontal Touch Scroller) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 w-full flex-nowrap" style={{ WebkitOverflowScrolling: 'touch' }}>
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
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                statusFilter === st.key
                  ? 'bg-[var(--brand-primary)] text-white font-bold shadow-sm'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-color)]'
              }`}
              style={{ minHeight: '32px' }}
            >
              {st.label}
            </button>
          ))}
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
