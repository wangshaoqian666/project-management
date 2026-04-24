import { lazy, Suspense } from 'react'
import { Card, Space } from 'antd'

const DashboardVisualization = lazy(() => import('./DashboardVisualization'))

function Compare() {
  return (
    <div>
      <Space align="center" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0 }}>数据对比分析</h2>
      </Space>

      <Suspense fallback={<Card loading style={{ marginBottom: 24 }} />}>
        <DashboardVisualization embedded />
      </Suspense>
    </div>
  )
}

export default Compare
