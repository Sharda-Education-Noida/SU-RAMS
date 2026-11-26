'use client';

import { Plus, Search, Edit, Trash2, ArrowUpDown, ChevronLeft, ChevronRight, Building2, MapPin, FileCheck, UserCog, Hash, Eye, ChevronDown, RotateCcw, Filter } from 'lucide-react';
import toast from 'react-hot-toast';
import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { useLayoutStore } from '@/store/useLayoutStore';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  ColumnDef,
  SortingState,
  PaginationState,
} from '@tanstack/react-table';

export default function ScholarsPage() {
  const router = useRouter();
  const [scholars, setScholars] = useState<any[]>([]);
  const [schools, setSchools] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [globalFilter, setGlobalFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 25,
  });

  const setHeader = useLayoutStore((state) => state.setHeader);
  const resetHeader = useLayoutStore((state) => state.resetHeader);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const fetchData = async () => {
    try {
      const [scholarsRes, authRes, schoolsRes, deptsRes] = await Promise.all([
        fetch('/api/scholars?t=' + Date.now(), { cache: 'no-store' }),
        fetch('/api/auth/me'),
        fetch('/api/schools'),
        fetch('/api/departments'),
      ]);
      
      if (scholarsRes.ok && authRes.ok) {
        const scholarsData = await scholarsRes.json();
        const authData = await authRes.json();
        
        setScholars(scholarsData.scholars || []);
        setCurrentUser(authData);
        if (authData.schoolId && (authData.rawRole === 'DEAN' || authData.rawRole === 'COORDINATOR')) {
          setSchoolFilter(authData.schoolId);
        }
        if (authData.departmentId && authData.rawRole === 'HOD') {
          if (authData.schoolId) setSchoolFilter(authData.schoolId);
          setDepartmentFilter(authData.departmentId);
        }
      }
      if (schoolsRes.ok) {
        const schoolsData = await schoolsRes.json();
        setSchools(schoolsData.schools || []);
      }
      if (deptsRes.ok) {
        const deptsData = await deptsRes.json();
        setDepartments(deptsData.departments || []);
      }
    } catch (e) {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openAddModal = useCallback(() => {
    router.push('/scholars/new');
  }, [router]);

  useEffect(() => {
    const showAddButton = ['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN', 'COORDINATOR'].includes(currentUser?.rawRole);
    setHeader(
      "Ph.D. Scholars",
      "Manage Ph.D. scholars across all university programs.",
      showAddButton ? (
        <button 
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[5px] bg-primary hover:bg-primary-hover text-white font-semibold text-sm shadow-sm hover:shadow-md transition-all duration-200"
        >
          <Plus className="w-4 h-4" />
          Add Scholar
        </button>
      ) : undefined
    );
    return () => resetHeader();
  }, [setHeader, resetHeader, currentUser?.rawRole, openAddModal]);

  const confirmDelete = (id: string) => {
    setDeletingId(id);
    setIsDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/scholars/${deletingId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      toast.success('Scholar deleted successfully');
      fetchData();
    } catch (e) {
      toast.error('Could not delete scholar');
    } finally {
      setIsDeleteModalOpen(false);
      setDeletingId(null);
    }
  };

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorFn: (row) => row.scholarId,
        id: 'id_enrollment',
        header: ({ column }) => {
          return (
            <button
              onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
              className="flex items-center gap-1 hover:text-foreground transition-colors uppercase w-full"
            >
              System ID
              <ArrowUpDown className="ml-1 h-3 w-3" />
            </button>
          )
        },
        cell: ({ row }) => {
          const scholar = row.original;
          return (
            <div>
              <p className="inline-flex items-center px-2.5 py-1 rounded-[5px] bg-primary-light text-primary font-bold text-xs mb-1">
                {scholar.scholarId}
              </p>
            </div>
          );
        },
      },
      {
        accessorFn: (row) => `${row.firstName} ${row.lastName}`,
        id: 'name',
        header: ({ column }) => {
          return (
            <button
              onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
              className="flex items-center gap-1 hover:text-foreground transition-colors uppercase w-full"
            >
              Name
              <ArrowUpDown className="ml-1 h-3 w-3" />
            </button>
          )
        },
        cell: ({ row }) => {
          const scholar = row.original;
          return (
            <div>
              <p className="text-sm font-medium text-foreground">{scholar.firstName} {scholar.lastName}</p>
            </div>
          );
        },
      },
      {
        accessorFn: (row) => row.createdAt,
        id: 'joinedDate',
        header: ({ column }) => {
          return (
            <button
              onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
              className="flex items-center gap-1 hover:text-foreground transition-colors uppercase w-full"
            >
              Joined Date
              <ArrowUpDown className="ml-1 h-3 w-3" />
            </button>
          )
        },
        cell: ({ row }) => (
          <span className="text-sm font-medium text-foreground">
            {new Date(row.original.createdAt).toLocaleDateString()}
          </span>
        ),
      },
      {
        accessorFn: (row) => row.status,
        id: 'status',
        header: () => <span className="uppercase flex justify-center">Status</span>,
        cell: ({ row }) => {
          const status = row.original.status;
          return (
            <div className="flex justify-center">
              <span className={`inline-flex items-center px-2.5 py-1 rounded-[5px] text-xs font-semibold ${
                status === 'ACTIVE' ? 'bg-success-light text-success' : 
                status === 'AWARDED' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                status === 'WITHDRAWN' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                status === 'GRADUATED' ? 'bg-primary-light text-primary' : 'bg-warning-light text-warning'
              }`}>
                {status}
              </span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <span className="uppercase flex justify-end">Actions</span>,
        cell: ({ row }) => {
          const scholar = row.original;
          return (
            <div className="flex items-center justify-end gap-2">
              <button 
                onClick={(e) => { e.stopPropagation(); router.push('/scholars/' + scholar.id); }}
                className="p-2 text-muted hover:text-primary transition-colors rounded-[5px] hover:bg-primary-light"
                title="View Details"
              >
                <Eye className="w-4 h-4" />
              </button>
              {['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(currentUser?.rawRole) && (
                <button 
                  onClick={(e) => { e.stopPropagation(); router.push('/scholars/' + scholar.id); }}
                  className="p-2 text-muted hover:text-primary transition-colors rounded-[5px] hover:bg-primary-light"
                  title="Edit Details"
                >
                  <Edit className="w-4 h-4" />
                </button>
              )}
              {['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(currentUser?.rawRole) && (
                <button 
                  onClick={(e) => { e.stopPropagation(); confirmDelete(scholar.id); }}
                  className="p-2 text-muted hover:text-danger transition-colors rounded-[5px] hover:bg-danger-light"
                  title="Delete Scholar"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        },
      }
    ],
    [currentUser, router, confirmDelete]
  );

  const isSchoolScoped = currentUser?.rawRole === 'DEAN' || currentUser?.rawRole === 'COORDINATOR';
  const isDepartmentScoped = currentUser?.rawRole === 'HOD';

  const availableSchools = useMemo(() => {
    let list = schools;
    if (list.length === 0) {
      const map = new Map();
      scholars.forEach((s) => {
        if (s.schoolId && s.school?.schoolName) {
          map.set(s.schoolId, { id: s.schoolId, schoolName: s.school.schoolName });
        }
      });
      list = Array.from(map.values());
    }
    if ((isSchoolScoped || isDepartmentScoped) && currentUser?.schoolId) {
      const filtered = list.filter((s: any) => s.id === currentUser.schoolId);
      if (filtered.length > 0) return filtered;
    }
    return list;
  }, [schools, scholars, isSchoolScoped, isDepartmentScoped, currentUser?.schoolId]);

  const availableDepartments = useMemo(() => {
    let list = departments;
    if (list.length === 0) {
      const map = new Map();
      scholars.forEach((s) => {
        if (s.departmentId && s.department?.departmentName) {
          map.set(s.departmentId, { id: s.departmentId, departmentName: s.department.departmentName, schoolId: s.schoolId });
        }
      });
      list = Array.from(map.values());
    }
    if (isDepartmentScoped && currentUser?.departmentId) {
      const filtered = list.filter((d: any) => d.id === currentUser.departmentId);
      if (filtered.length > 0) return filtered;
    }
    if (schoolFilter === 'all') return list;
    return list.filter((d: any) => d.schoolId === schoolFilter);
  }, [departments, scholars, schoolFilter, isDepartmentScoped, currentUser?.departmentId]);

  const filteredScholars = useMemo(() => {
    return scholars.filter((scholar) => {
      const matchSchool = schoolFilter === 'all' || scholar.schoolId === schoolFilter;
      const matchDept = departmentFilter === 'all' || scholar.departmentId === departmentFilter;
      const matchStatus = statusFilter === 'all' || scholar.status === statusFilter;
      const matchVerification = verificationFilter === 'all' || scholar.verificationStatus === verificationFilter;
      return matchSchool && matchDept && matchStatus && matchVerification;
    });
  }, [scholars, schoolFilter, departmentFilter, statusFilter, verificationFilter]);

  const hasActiveFilters = schoolFilter !== 'all' || departmentFilter !== 'all' || statusFilter !== 'all' || verificationFilter !== 'all' || globalFilter !== '';

  const clearFilters = () => {
    if (isSchoolScoped && currentUser?.schoolId) {
      setSchoolFilter(currentUser.schoolId);
      setDepartmentFilter('all');
    } else if (isDepartmentScoped && currentUser?.departmentId) {
      if (currentUser.schoolId) setSchoolFilter(currentUser.schoolId);
      else setSchoolFilter('all');
      setDepartmentFilter(currentUser.departmentId);
    } else {
      setSchoolFilter('all');
      setDepartmentFilter('all');
    }
    setStatusFilter('all');
    setVerificationFilter('all');
    setGlobalFilter('');
  };

  const table = useReactTable({
    data: filteredScholars,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    state: {
      sorting,
      globalFilter,
      pagination,
    },
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: (row, _columnId, filterValue) => {
      const s = row.original;
      const search = String(filterValue).toLowerCase();
      const name = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
      const scholarId = (s.scholarId || '').toLowerCase();
      const enNo = (s.enrollmentNumber || '').toLowerCase();
      const school = (s.school?.schoolName || '').toLowerCase();
      const dept = (s.department?.departmentName || '').toLowerCase();
      const program = (s.program || '').toLowerCase();
      return name.includes(search) || 
             scholarId.includes(search) || 
             enNo.includes(search) || 
             school.includes(search) || 
             dept.includes(search) || 
             program.includes(search);
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      {/* Header handled by useLayoutStore */}

      {/* Filters Bar */}
      <div className="bg-surface rounded-xl border border-border p-4 shadow-xs space-y-3">
        {/* Search Row */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              placeholder="Search by System ID, Roll No, name, school, department..."
              value={globalFilter ?? ''}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-border bg-background/50 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface transition-all"
            />
          </div>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-slate-100 text-xs font-semibold text-muted hover:text-foreground transition-colors shrink-0"
              title="Clear all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
          )}
        </div>

        {/* All Dropdowns in Same Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full">
          {/* School Filter */}
          <div className="relative w-full">
            <select
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value);
                setDepartmentFilter('all');
              }}
              disabled={isSchoolScoped || isDepartmentScoped}
              className="w-full pl-3 pr-8 py-2 rounded-lg border border-border bg-background/50 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface appearance-none cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {!(isSchoolScoped || isDepartmentScoped) && <option value="all">All Schools</option>}
              {availableSchools.map((school: any) => (
                <option key={school.id} value={school.id}>
                  {school.schoolName}
                </option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>

          {/* Department Filter */}
          <div className="relative w-full">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              disabled={isDepartmentScoped}
              className="w-full pl-3 pr-8 py-2 rounded-lg border border-border bg-background/50 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface appearance-none cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {!isDepartmentScoped && <option value="all">All Departments</option>}
              {availableDepartments.map((dept: any) => (
                <option key={dept.id} value={dept.id}>
                  {dept.departmentName}
                </option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>

          {/* Status Filter */}
          <div className="relative w-full">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full pl-3 pr-8 py-2 rounded-lg border border-border bg-background/50 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface appearance-none cursor-pointer transition-all"
            >
              <option value="all">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="AWARDED">Awarded</option>
              <option value="WITHDRAWN">Withdrawn</option>
              <option value="GRADUATED">Graduated</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>

          {/* Matriculation Filter */}
          <div className="relative w-full">
            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              className="w-full pl-3 pr-8 py-2 rounded-lg border border-border bg-background/50 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface appearance-none cursor-pointer transition-all"
            >
              <option value="all">All Matriculation</option>
              <option value="COMPLETE">Complete</option>
              <option value="PENDING">Pending</option>
              <option value="DRAFT">Draft</option>
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Active Filters Summary count & Quick Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted pt-1">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong className="text-foreground">{table.getRowModel().rows.length}</strong> of{' '}
              <strong className="text-foreground">{table.getFilteredRowModel().rows.length}</strong> scholars
              {scholars.length !== table.getFilteredRowModel().rows.length && (
                <span> (from <strong className="text-foreground">{scholars.length}</strong> total)</span>
              )}
            </span>
            {hasActiveFilters && (
              <span className="text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full text-[11px]">Filtered results</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <div className="relative">
              <select
                value={table.getState().pagination.pageSize}
                onChange={(e) => {
                  table.setPageSize(Number(e.target.value));
                }}
                className="pl-2.5 pr-6 py-1 rounded-md border border-border bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary appearance-none cursor-pointer"
              >
                {[25, 50, 100, 150, 200].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-muted" />
            </div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-surface rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-border bg-background/50 text-left">
                  {headerGroup.headers.map((header, idx) => (
                    <th key={header.id} className={`text-left text-xs font-semibold text-muted tracking-wider px-5 py-3.5 ${idx === 0 ? 'border-l-4 border-l-transparent' : ''}`}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            {loading ? (
              <tbody>
                <tr>
                  <td colSpan={columns.length} className="text-center py-16 text-muted text-sm">
                    Loading scholars...
                  </td>
                </tr>
              </tbody>
            ) : table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <tbody 
                  key={row.id}
                  onClick={() => router.push('/scholars/' + row.original.id)}
                  className="group cursor-pointer hover:bg-slate-50/90 transition-colors border-b border-slate-200"
                >
                  <tr className="transition-colors">
                    {row.getVisibleCells().map((cell, idx) => (
                      <td 
                        key={cell.id} 
                        className={`px-5 py-3 border-b-0 pt-4 ${
                          idx === 0 
                            ? 'border-l-4 border-l-transparent group-hover:border-l-primary transition-all' 
                            : ''
                        }`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200 group-hover:border-slate-300 transition-colors">
                    <td 
                      colSpan={columns.length} 
                      className="px-5 pb-4 pt-1 border-l-4 border-l-transparent group-hover:border-l-primary transition-all"
                    >
                      <div className="bg-slate-50/80 border border-slate-200/80 rounded-[5px] px-3 py-1.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-2 group-hover:bg-white group-hover:border-slate-300 group-hover:text-slate-700 group-hover:shadow-xs transition-all duration-200">
                        <span className="flex items-center gap-1"><Hash className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" /> Roll No.: <span className="font-semibold text-slate-700">{row.original.enrollmentNumber || 'N/A'}</span></span>
                        <span className="hidden sm:inline text-slate-300">|</span>
                        <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" /> <span className="font-medium">{row.original.school?.schoolName || 'N/A'}</span></span>
                        <span className="hidden sm:inline text-slate-300">|</span>
                        <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" /> <span className="font-medium">{row.original.program || row.original.department?.departmentName || 'N/A'}</span></span>
                        <span className="hidden sm:inline text-slate-300">|</span>
                        <span className="flex items-center gap-1"><FileCheck className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" /> Matriculation: <span className="font-medium">{row.original.verificationStatus === 'COMPLETE' ? 'Complete' : row.original.verificationStatus === 'PENDING' ? 'Pending' : 'Draft'}</span></span>
                        {row.original.supervisor && (
                          <>
                            <span className="hidden sm:inline text-slate-300">|</span>
                            <span className="flex items-center gap-1"><UserCog className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary transition-colors" /> Assignment: <span className="font-medium">{row.original.supervisor.status === 'VERIFIED_RDC' ? 'Verified by RDC' : 'Pending RDC Verification'}</span></span>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              ))
            ) : (
              <tbody>
                <tr>
                  <td colSpan={columns.length} className="text-center py-16 text-muted text-sm">
                    No scholars found.
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>
        
        {/* Pagination Controls */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-border bg-background/30">
          <div className="text-sm text-muted">
            Page {table.getState().pagination.pageIndex + 1} of{' '}
            {table.getPageCount() || 1}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="p-2 rounded-[5px] border border-border hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="p-2 rounded-[5px] border border-border hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface w-full max-w-sm rounded-2xl shadow-xl border border-border overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 bg-danger-light text-danger rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground">Confirm Deletion</h3>
              <p className="text-sm text-muted">
                Are you sure you want to delete this scholar? This action cannot be undone.
              </p>
            </div>
            <div className="px-6 py-4 bg-background border-t border-border flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => { setIsDeleteModalOpen(false); setDeletingId(null); }}
                className="px-4 py-2 text-sm font-medium text-muted hover:text-foreground bg-surface-hover hover:bg-border-light rounded-[5px] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-danger hover:bg-red-600 rounded-[5px] shadow-sm hover:shadow transition-all"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
