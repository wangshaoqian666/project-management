import ReactECharts from 'echarts-for-react'
import { Empty, Spin } from 'antd'

const enhanceSeries = (series) => {
  return (series || []).map(s => {
    const len = Array.isArray(s?.data) ? s.data.length : 0
    if (len > 200) {
      return {
        ...s,
        animation: false,
        large: true,
        largeThreshold: 200,
        progressive: 1000,
        showSymbol: false
      }
    }
    return s
  })
}

const buildPieOption = ({ title, data }) => ({
  title: title ? { text: title, left: 'center' } : undefined,
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [
    {
      type: 'pie',
      radius: ['35%', '70%'],
      avoidLabelOverlap: true,
      label: { formatter: '{b}: {d}%' },
      data: data || []
    }
  ]
})

const buildBarOption = ({ title, categories, series, layout }) => {
  const horizontal = layout === 'horizontal'
  return {
    title: title ? { text: title, left: 'center' } : undefined,
    tooltip: { trigger: 'axis' },
    legend: { top: 28 },
    grid: horizontal ? { left: 120, right: 24, top: 72, bottom: 24 } : { left: 48, right: 24, top: 72, bottom: 48 },
    xAxis: horizontal ? { type: 'value' } : { type: 'category', data: categories || [] },
    yAxis: horizontal ? { type: 'category', data: categories || [] } : { type: 'value' },
    series: enhanceSeries(series)
  }
}

const buildLineOption = ({ title, categories, series, yAxis }) => ({
  title: title ? { text: title, left: 'center' } : undefined,
  tooltip: { trigger: 'axis' },
  legend: { top: 28 },
  grid: { left: 56, right: 56, top: 72, bottom: 48 },
  xAxis: { type: 'category', data: categories || [] },
  yAxis: yAxis || { type: 'value' },
  series: enhanceSeries(series)
})

const buildRadarOption = ({ title, indicators, series }) => ({
  title: title ? { text: title, left: 'center' } : undefined,
  tooltip: {},
  legend: { type: 'scroll', top: 8 },
  radar: {
    indicator: indicators || [],
    top: 96,
    radius: '58%',
    splitNumber: 4
  },
  series: [
    {
      type: 'radar',
      data: series || []
    }
  ]
})

export const buildChartOption = ({ chartType, title, data, categories, series, yAxis, indicators, barLayout }) => {
  if (chartType === 'pie') return buildPieOption({ title, data })
  if (chartType === 'bar') return buildBarOption({ title, categories, series, layout: barLayout })
  if (chartType === 'line') return buildLineOption({ title, categories, series, yAxis })
  if (chartType === 'radar') return buildRadarOption({ title, indicators, series })
  return null
}

function BaseChart({ option, loading, style, height = 360, onEvents }) {
  if (loading) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin />
      </div>
    )
  }

  if (!option) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Empty description="暂无可视化数据" />
      </div>
    )
  }

  return <ReactECharts option={option} style={{ height, width: '100%', ...style }} onEvents={onEvents} />
}

export default BaseChart
