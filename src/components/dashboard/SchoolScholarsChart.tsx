'use client';

import React, { useState, useMemo } from 'react';
import { BarChart3, Filter, Users, School as SchoolIcon } from 'lucide-react';

export interface SchoolStat {
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  total: number;
  byStatus: {
    ALL: number;
    ACTIVE: number;
    THESIS_SUBMITTED: number;
    AWARDED: number;
    WITHDRAW: number;
    INACTIVE: number;
  };
}

interface SchoolScholarsChartProps {
  data: SchoolStat[];
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'ACTIVE', label: 'In Progress / Active' },
  { value: 'THESIS_SUBMITTED', label: 'Thesis Submitted' },
  { value: 'AWARDED', label: 'Ph.D. Awarded' },
  { value: 'WITHDRAW', label: 'Withdrawn' },
  { value: 'INACTIVE', label: 'Inactive' },
];

// Vibrant distinct colors matching the reference screenshot (Red, Green, Blue, Yellow, Orange, etc.)
const PILLAR_COLORS = [
  { fill: '#E53935', border: '#C62828', hover: '#EF5350', text: '#B71C1C' }, // Red
  { fill: '#10B981', border: '#059669', hover: '#34D399', text: '#065F46' }, // Green
  { fill: '#0284C7', border: '#0369A1', hover: '#38BDF8', text: '#075985' }, // Blue
  { fill: '#EAB308', border: '#CA8A04', hover: '#FDE047', text: '#854D0E' }, // Yellow
  { fill: '#FF5722', border: '#E64A19', hover: '#FF7043', text: '#BF360C' }, // Orange
  { fill: '#8B5CF6', border: '#7C3AED', hover: '#A78BFA', text: '#5B21B6' }, // Purple
  { fill: '#EC4899', border: '#DB2777', hover: '#F472B6', text: '#9D174D' }, // Pink
  { fill: '#14B8A6', border: '#0D9488', hover: '#2DD4BF', text: '#115E59' }, // Teal
  { fill: '#6366F1', border: '#4F46E5', hover: '#818CF8', text: '#3730A3' }, // Indigo
  { fill: '#06B6D4', border: '#0891B2', hover: '#22D3EE', text: '#155E75' }, // Cyan
  { fill: '#84CC16', border: '#65A30D', hover: '#A3E635', text: '#3F6212' }, // Lime
  { fill: '#F43F5E', border: '#E11D48', hover: '#FB7185', text: '#9F1239' }, // Rose
  { fill: '#D97706', border: '#B45309', hover: '#FBBF24', text: '#78350F' }, // Amber
  { fill: '#059669', border: '#047857', hover: '#10B981', text: '#064E3B' }, // Emerald
];

export default function SchoolScholarsChart({ data = [] }: SchoolScholarsChartProps) {
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [hoveredSchool, setHoveredSchool] = useState<SchoolStat | null>(null);

  // Compute scholar count for each school based on selected status
  const chartItems = useMemo(() => {
    return data.map((school, index) => {
      const count = school.byStatus?.[selectedStatus as keyof typeof school.byStatus] ?? 0;
      const color = PILLAR_COLORS[index % PILLAR_COLORS.length];
      return {
        ...school,
        count,
        color,
      };
    });
  }, [data, selectedStatus]);

  // Total count in current view
  const totalCount = useMemo(() => {
    return chartItems.reduce((acc, curr) => acc + curr.count, 0);
  }, [chartItems]);

  // Maximum scholar count among all schools in current view
  const maxVal = useMemo(() => {
    const max = Math.max(...chartItems.map((c) => c.count), 0);
    return max;
  }, [chartItems]);

  // Compute clean Y-axis scale and tick marks (matching "Scale: 1 Unit = 10 Students" reference)
  const { maxScale, tickStep, ticks } = useMemo(() => {
    let step = 10;
    if (maxVal === 0) {
      step = 2;
    } else if (maxVal <= 5) {
      step = 1;
    } else if (maxVal <= 10) {
      step = 2;
    } else if (maxVal <= 25) {
      step = 5;
    } else if (maxVal <= 60) {
      step = 10;
    } else if (maxVal <= 120) {
      step = 20;
    } else if (maxVal <= 250) {
      step = 50;
    } else {
      step = Math.ceil(maxVal / 6 / 50) * 50;
    }

    const calculatedMax = Math.max(Math.ceil((maxVal || step) / step) * step, step * 4);
    const tickList: number[] = [];
    for (let t = calculatedMax; t >= 0; t -= step) {
      tickList.push(t);
    }

    return {
      maxScale: calculatedMax,
      tickStep: step,
      ticks: tickList,
    };
  }, [maxVal]);

  const selectedStatusLabel = STATUS_OPTIONS.find((s) => s.value === selectedStatus)?.label || 'All';

  return (
    <div className="bg-surface rounded-xl shadow-sm border border-border p-6 transition-all duration-200">
      {/* Chart Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary-light">
              <BarChart3 className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                School-wise Scholars Distribution
              </h2>
              <p className="text-xs text-muted">
                Showing total scholar count across schools by Ph.D. / progress status
              </p>
            </div>
          </div>
        </div>

        {/* Filter Dropdown & Total Badge */}
        <div className="flex items-center gap-3 self-start sm:self-auto flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-semibold text-foreground">
            <Users className="w-3.5 h-3.5 text-primary" />
            <span>Total:</span>
            <span className="text-primary font-bold">{totalCount}</span>
            <span className="text-muted font-normal">Scholars</span>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted hidden sm:inline" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              aria-label="Filter progress or Ph.D. status"
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold text-foreground hover:bg-surface-hover/50 focus:outline-none focus:ring-2 focus:ring-primary/20 shadow-2xs cursor-pointer"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Dynamic Scale Indicator & Live Hover School Info */}
      <div className="mt-4 mb-2 flex items-center justify-center min-h-[36px]">
        {hoveredSchool ? (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-md border border-slate-700 animate-in fade-in duration-150 flex-wrap justify-center">
            <SchoolIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-bold text-amber-300">{hoveredSchool.schoolName} ({hoveredSchool.schoolCode})</span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-200">
              {hoveredSchool.byStatus?.[selectedStatus as keyof typeof hoveredSchool.byStatus] ?? 0} Scholars
            </span>
            {totalCount > 0 && (
              <>
                <span className="text-slate-500">•</span>
                <span className="text-emerald-400 font-bold">
                  Share of Total: {(((hoveredSchool.byStatus?.[selectedStatus as keyof typeof hoveredSchool.byStatus] ?? 0) / totalCount) * 100).toFixed(1)}%
                </span>
              </>
            )}
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-900 text-xs font-bold tracking-wide shadow-2xs">
            <span>Scale: 1 Unit = {tickStep} Scholars</span>
            <span className="text-purple-400">•</span>
            <span className="text-[11px] font-medium text-purple-700">Filter: {selectedStatusLabel}</span>
          </div>
        )}
      </div>

      {/* Main Chart Graphic Area - 100% Responsive, no horizontal scroll */}
      <div className="relative pt-6 pb-2 w-full">
        <div className="w-full h-[360px] relative flex">
          
          {/* Y-Axis Column (Scale numbers + Axis line with Arrow) */}
          <div className="w-16 flex-shrink-0 flex flex-col justify-between items-end pr-2 relative">
            {/* Arrowhead at the top of Y-axis */}
            <div className="absolute right-[-4px] top-[-8px] text-purple-800">
              <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
                <polygon points="5,0 10,12 0,12" />
              </svg>
            </div>

            {/* Y-Axis Line */}
            <div className="absolute right-0 top-0 bottom-0 w-[2.5px] bg-purple-800" />

            {/* Y-Axis Tick Labels */}
            {ticks.map((tickVal) => (
              <div
                key={tickVal}
                className="text-xs font-bold text-purple-900 pr-2 select-none"
              >
                {tickVal}
              </div>
            ))}
          </div>

          {/* Chart Plotting Body */}
          <div className="flex-1 relative flex flex-col justify-between pl-3 pr-8 min-w-0">
            
            {/* Horizontal Gridlines */}
            <div className="absolute inset-x-0 top-0 bottom-0 flex flex-col justify-between pointer-events-none pr-8">
              {ticks.map((tickVal) => (
                <div
                  key={tickVal}
                  className="w-full border-b border-purple-100 border-dashed"
                />
              ))}
            </div>

            {/* Pillars Container */}
            <div className="absolute inset-x-3 bottom-0 top-4 flex items-end justify-around gap-1.5 sm:gap-2 z-10 pr-6">
              {chartItems.map((item, index) => {
                const heightPercent = maxScale > 0 ? (item.count / maxScale) * 100 : 0;
                const isHovered = hoveredSchool?.schoolId === item.schoolId;

                return (
                  <div
                    key={item.schoolId}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-0 max-w-[60px] group relative cursor-pointer"
                    onMouseEnter={() => setHoveredSchool(item)}
                    onMouseLeave={() => setHoveredSchool(null)}
                  >
                    {/* Count on top of the pillar */}
                    <div
                      className={`text-xs font-bold mb-1 transition-all duration-200 select-none ${
                        item.count > 0 ? 'text-foreground' : 'text-muted/60 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {item.count}
                    </div>

                    {/* Pillar Bar (Height dynamically calculated with respect to maxScale) */}
                    <div
                      style={{
                        height: `${Math.max(heightPercent, item.count > 0 ? 3 : 0)}%`,
                        backgroundColor: item.color.fill,
                        borderColor: item.color.border,
                      }}
                      className={`w-full rounded-t-sm border border-b-0 shadow-sm transition-all duration-500 ease-out hover:brightness-110 ${
                        isHovered ? 'ring-2 ring-primary ring-offset-1 scale-x-105' : ''
                      }`}
                    />

                    {/* Hover Floating Tooltip - Positioned relative to the bar height to avoid top clipping */}
                    {isHovered && (
                      <div
                        style={{
                          bottom: heightPercent > 55 ? 'auto' : `${Math.max(heightPercent + 7, 12)}%`,
                          top: heightPercent > 55 ? '12px' : 'auto',
                        }}
                        className={`absolute z-40 pointer-events-none min-w-[240px] max-w-[320px] p-3 bg-slate-900/95 backdrop-blur-sm text-white rounded-xl shadow-2xl text-left border border-slate-700 animate-in fade-in zoom-in-95 duration-150 ${
                          index < 2
                            ? 'left-0'
                            : index >= chartItems.length - 2
                            ? 'right-0'
                            : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        {/* Full School Name Header */}
                        <div className="flex items-start gap-2">
                          <div className="p-1.5 rounded-md bg-primary/20 text-primary-light shrink-0 mt-0.5">
                            <SchoolIcon className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="font-bold text-xs text-white leading-tight">
                              {item.schoolName}
                            </h4>
                            <span className="text-[10px] font-semibold text-slate-400 mt-0.5 inline-block">
                              School Code: <span className="text-amber-400">{item.schoolCode}</span>
                            </span>
                          </div>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-3 text-[11px]">
                            <span className="text-slate-400">{selectedStatusLabel}:</span>
                            <span className="font-bold text-amber-400">
                              {item.count} Scholar{item.count !== 1 ? 's' : ''}
                            </span>
                          </div>

                          {/* Share of Total */}
                          {totalCount > 0 && (
                            <div className="pt-1.5 border-t border-slate-800">
                              <div className="flex items-center justify-between gap-3 text-[11px]">
                                <span className="text-slate-400 font-medium">Share of Total:</span>
                                <span className="font-bold text-emerald-400">
                                  {((item.count / totalCount) * 100).toFixed(1)}%
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                ({item.count} of {totalCount} scholars)
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* X-Axis Line & Arrow */}
            <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-purple-800 flex items-center">
              {/* Arrowhead at the right of X-axis */}
              <div className="absolute right-[-4px] top-[-4px] text-purple-800">
                <svg width="12" height="10" viewBox="0 0 12 10" fill="currentColor">
                  <polygon points="12,5 0,0 0,10" />
                </svg>
              </div>
            </div>

          </div>
        </div>

        {/* X-Axis Labels (School Codes under each pillar) - 100% Responsive */}
        <div className="w-full flex pl-16 pr-8 pt-2.5">
          <div className="flex-1 flex justify-around gap-1.5 sm:gap-2 pl-3">
            {chartItems.map((item) => (
              <div
                key={item.schoolId}
                className="flex-1 min-w-0 max-w-[60px] text-center"
                title={`${item.schoolName} (${item.schoolCode})`}
              >
                <span className="text-[10px] sm:text-[11px] font-bold text-purple-950 block truncate">
                  {item.schoolCode}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Legend / Schools Summary */}
      <div className="mt-5 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-foreground">X-Axis:</span>
          <span>Schools ({chartItems.length} Schools)</span>
          <span className="mx-2 text-border">•</span>
          <span className="font-semibold text-foreground">Y-Axis:</span>
          <span>Count of Scholars</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {chartItems.map((item) => (
            <div 
              key={item.schoolId} 
              className="flex items-center gap-1 cursor-pointer hover:bg-surface-hover px-1.5 py-0.5 rounded transition-colors"
              title={`${item.schoolName} (${item.schoolCode}): ${item.count} scholars (${totalCount > 0 ? ((item.count / totalCount) * 100).toFixed(1) : 0}% of total)`}
              onMouseEnter={() => setHoveredSchool(item)}
              onMouseLeave={() => setHoveredSchool(null)}
            >
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: item.color.fill }}
              />
              <span className="text-[11px] font-medium text-foreground">{item.schoolCode}:</span>
              <span className="text-[11px] font-bold text-primary">{item.count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
