import { useState, useEffect } from 'react'
import { Card, Row, Col, Statistic, message } from 'antd'
import { getProjects, getTasks } from '../services/api'

function Dashboard() {
  const [stats, setStats] = useState({ projects: 0, tasks: 0, doneTasks: 0 })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [projectsRes, tasksRes] = await Promise.all([getProjects(), getTasks()])
      const projects = projectsRes.data
      const tasks = tasksRes.data
      setStats({
        projects: projects.length,
        tasks: tasks.length,
        doneTasks: tasks.filter(t => t.status === 'done').length
      })
    } catch (err) {
      console.error(err)
      message.error('加载概览数据失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>数据概览</h2>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card loading={loading}>
            <Statistic title="项目总数" value={stats.projects} />
          </Card>
        </Col>
        <Col span={8}>
          <Card loading={loading}>
            <Statistic title="任务总数" value={stats.tasks} />
          </Card>
        </Col>
        <Col span={8}>
          <Card loading={loading}>
            <Statistic title="已完成任务" value={stats.doneTasks} />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

export default Dashboard
