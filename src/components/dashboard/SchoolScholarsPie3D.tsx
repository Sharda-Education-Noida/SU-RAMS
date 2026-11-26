'use client';

import React, { useState, useMemo } from 'react';
import { PieChart as PieChartIcon, Users } from 'lucide-react';
import { SchoolStat } from './SchoolScholarsChart';

interface SchoolScholarsPie3DProps {
  data: SchoolStat[];
}

const PIE_COLORS = [
  { top: '#EF4444', text: '#991B1B' }, // Red
  { top: '#10B981', text: '#065F46' }, // Green
  { top: '#0EA5E9', text: '#075985' }, // Blue
  { top: '#F59E0B', text: '#92400E' }, // Yellow
  { top: '#F97316', text: '#9A3412' }, // Orange
  { top: '#8B5CF6', text: '#5B21B6' }, // Purple
  { top: '#EC4899', text: '#9D174D' }, // Pink
  { top: '#14B8A6', text: '#115E59' }, // Teal
  { top: '#6366F1', text: '#3730A3' }, // Indigo
  { top: '#06B6D4', text: '#155E75' }, // Cyan
  { top: '#84CC16', text: '#3F6212' }, // Lime
  { top: '#F43F5E', text: '#9F1239' }, // Rose
  { top: '#D97706', text: '#78350F' }, // Amber
  { top: '#10B981', text: '#064E3B' }, // Emerald
];

const STATUS_COLORS: Record<string, { top: string; text: string }> = {
  ACTIVE: { top: '#10B981', text: '#065F46' }, // Green
  THESIS_SUBMITTED: { top: '#8B5CF6', text: '#5B21B6' }, // Purple
  AWARDED: { top: '#F59E0B', text: '#92400E' }, // Gold
  WITHDRAW: { top: '#EF4444', text: '#991B1B' }, // Red
  INACTIVE: { top: '#64748B', text: '#334155' }, // Slate
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'In Progress / Active',
  THESIS_SUBMITTED: 'Thesis Submitted',
  AWARDED: 'Ph.D. Awarded',
  WITHDRAW: 'Withdrawn',
  INACTIVE: 'Inactive',
};

export default function SchoolScholarsPie3D({ data = [] }: SchoolScholarsPie3DProps) {
  const [viewMode, setViewMode] = useState<'SCHOOL' | 'STATUS'>('SCHOOL');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Compute items based on viewMode
  const chartItems = useMemo(() => {
    if (viewMode === 'STATUS') {
      // Aggregate across all schools by Ph.D. status
      const statusCounts: Record<string, number> = {
        ACTIVE: 0,
        THESIS_SUBMITTED: 0,
        AWARDED: 0,
        WITHDRAW: 0,
        INACTIVE: 0,
      };

      for (const school of data) {
        if (!school.byStatus) continue;
        statusCounts.ACTIVE += school.byStatus.ACTIVE || 0;
        statusCounts.THESIS_SUBMITTED += school.byStatus.THESIS_SUBMITTED || 0;
        statusCounts.AWARDED += school.byStatus.AWARDED || 0;
        statusCounts.WITHDRAW += school.byStatus.WITHDRAW || 0;
        statusCounts.INACTIVE += school.byStatus.INACTIVE || 0;
      }

      const total = Object.values(statusCounts).reduce((a, b) => a + b, 0);

      return Object.entries(statusCounts)
        .filter(([_, count]) => count > 0)
        .map(([statusKey, count], idx) => {
          const percentage = total > 0 ? (count / total) * 100 : 0;
          return {
            id: statusKey,
            code: statusKey,
            name: STATUS_LABELS[statusKey] || statusKey,
            count,
            percentage,
            colors: STATUS_COLORS[statusKey] || PIE_COLORS[idx % PIE_COLORS.length],
          };
        });
    } else {
      // By School
      const total = data.reduce((acc, curr) => acc + (curr.total || 0), 0);

      // Filter schools that have scholars, sort by count descending
      const activeSchools = data
        .filter((s) => (s.total || 0) > 0)
        .sort((a, b) => b.total - a.total);

      return activeSchools.map((school, idx) => {
        const count = school.total || 0;
        const percentage = total > 0 ? (count / total) * 100 : 0;
        return {
          id: school.schoolId,
          code: school.schoolCode,
          name: school.schoolName,
          count,
          percentage,
          colors: PIE_COLORS[idx % PIE_COLORS.length],
        };
      });
    }
  }, [data, viewMode]);

  const totalCount = useMemo(() => {
    return chartItems.reduce((acc, curr) => acc + curr.count, 0);
  }, [chartItems]);

  // Compute 2D Pie Slices angles and coordinates
  const slices = useMemo(() => {
    if (totalCount === 0 || chartItems.length === 0) return [];

    let currentAngle = -Math.PI / 2; // Start from top (-90 deg)
    const result = [];

    for (let i = 0; i < chartItems.length; i++) {
      const item = chartItems[i];
      const sliceAngle = (item.count / totalCount) * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sliceAngle;
      const midAngle = startAngle + sliceAngle / 2;

      currentAngle = endAngle;

      result.push({
        ...item,
        index: i,
        startAngle,
        endAngle,
        midAngle,
        sliceAngle,
      });
    }

    return result;
  }, [chartItems, totalCount]);

  // SVG 2D Pie configuration
  const cx = 160;
  const cy = 160;
  const radius = 135;

  // Selected item (either hovered or the largest item)
  const activeItem = hoveredIndex !== null ? chartItems[hoveredIndex] : chartItems[0];

  return (
    <div className="bg-surface rounded-xl shadow-sm border border-border p-6 transition-all duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
              <PieChartIcon className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                Scholars Distribution (Count & %)
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wider">
                  Analytics
                </span>
              </h2>
              <p className="text-xs text-muted">
                Visual 2D pie breakdown with scholar count and percentage share
              </p>
            </div>
          </div>
        </div>

        {/* View Mode Toggle (By School vs By Status) & Total Badge */}
        <div className="flex items-center gap-3 self-start sm:self-auto flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-semibold text-foreground">
            <Users className="w-3.5 h-3.5 text-primary" />
            <span>Total:</span>
            <span className="text-primary font-bold">{totalCount}</span>
            <span className="text-muted font-normal">Scholars</span>
          </div>

          <div className="inline-flex rounded-lg border border-border bg-background p-1 shadow-2xs">
            <button
              onClick={() => {
                setViewMode('SCHOOL');
                setHoveredIndex(null);
              }}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                viewMode === 'SCHOOL'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              By School
            </button>
            <button
              onClick={() => {
                setViewMode('STATUS');
                setHoveredIndex(null);
              }}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                viewMode === 'STATUS'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              By Ph.D. Status
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: 2D Pie Chart Centered */}
      <div className="mt-6 flex flex-col items-center justify-center relative select-none">
        {totalCount === 0 ? (
          <div className="py-24 text-center text-sm text-muted">
            No scholars found for this view.
          </div>
        ) : (
          <div className="relative w-full max-w-[340px] aspect-square flex items-center justify-center">
            <svg
              viewBox="0 0 320 320"
              className="w-full h-full overflow-visible drop-shadow-md"
            >
              {/* Draw 2D Pie Slices */}
              {slices.map((slice) => {
                const isHovered = hoveredIndex === slice.index;
                
                // Pop out translation along angle on hover
                const offsetX = isHovered ? Math.cos(slice.midAngle) * 8 : 0;
                const offsetY = isHovered ? Math.sin(slice.midAngle) * 8 : 0;

                // Perimeter points
                const x0 = cx + radius * Math.cos(slice.startAngle);
                const y0 = cy + radius * Math.sin(slice.startAngle);
                const x1 = cx + radius * Math.cos(slice.endAngle);
                const y1 = cy + radius * Math.sin(slice.endAngle);

                const largeArcFlag = slice.sliceAngle > Math.PI ? 1 : 0;

                // 2D Pie slice path
                const slicePath = `
                  M ${cx} ${cy}
                  L ${x0} ${y0}
                  A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x1} ${y1}
                  Z
                `;

                // On-slice label position
                const labelRadius = radius * 0.68;
                const labelX = cx + labelRadius * Math.cos(slice.midAngle);
                const labelY = cy + labelRadius * Math.sin(slice.midAngle);

                return (
                  <g
                    key={slice.id}
                    transform={`translate(${offsetX}, ${offsetY})`}
                    className="cursor-pointer transition-transform duration-200 ease-out"
                    onMouseEnter={() => setHoveredIndex(slice.index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    {/* Pie Slice Sector - seamless without white line */}
                    <path
                      d={slicePath}
                      fill={slice.colors.top}
                      stroke={slice.colors.top}
                      strokeWidth="0.5"
                      className={`transition-all duration-200 ${
                        isHovered ? 'filter brightness-110 drop-shadow-lg' : ''
                      }`}
                    />

                    {/* On-Slice Percentage Badge (for slices >= 5%) */}
                    {slice.percentage >= 5 && (
                      <g transform={`translate(${labelX}, ${labelY})`}>
                        <rect
                          x="-20"
                          y="-10"
                          width="40"
                          height="20"
                          rx="5"
                          fill="#0f172a"
                          fillOpacity="0.85"
                        />
                        <text
                          x="0"
                          y="4"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="bold"
                          className="pointer-events-none"
                        >
                          {slice.percentage.toFixed(1)}%
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Focal Active Slice Pill */}
        {activeItem && (
          <div className="mt-4 inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-slate-900 text-white shadow-lg border border-slate-700 animate-in fade-in duration-200 text-xs flex-wrap justify-center">
            <span
              className="w-3 h-3 rounded-full shrink-0 shadow-sm"
              style={{ backgroundColor: activeItem.colors.top }}
            />
            <span className="font-bold text-amber-300">
              {activeItem.code}: {activeItem.name}
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-200 font-semibold">
              {activeItem.count} Scholars
            </span>
            <span className="text-slate-500">•</span>
            <span className="font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-700/50">
              {activeItem.percentage.toFixed(1)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
