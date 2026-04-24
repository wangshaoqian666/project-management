import { useState } from 'react'
import { Card, Upload, Button, Table, message, Alert, Typography, Tag } from 'antd'
import { UploadOutlined, CloudUploadOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { previewExcel, importExcel } from '../services/api'

const { Paragraph } = Typography

function Import() {
  const [fileList, setFileList] = useState([])
  const [previewData, setPreviewData] = useState({ headers: [], data: [] })
  const [importResult, setImportResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)

  const handlePreview = async (file) => {
    setPreviewLoading(true)
    try {
      const { data } = await previewExcel(file)
      setPreviewData(data)
      message.success('解析成功，请预览数据')
    } catch (err) {
      message.error('解析 Excel 失败')
    } finally {
      setPreviewLoading(false)
    }
    return false // 阻止默认上传
  }

  const handleImport = async () => {
    if (fileList.length === 0) {
      message.warning('请先选择文件')
      return
    }
    setLoading(true)
    try {
      const { data } = await importExcel(fileList[0].originFileObj)
      setImportResult(data)
      message.success(data.noticeText || data.message || '导入完成')
      setPreviewData({ headers: [], data: [] })
      setFileList([])
    } catch (err) {
      message.error(err.response?.data?.error || '数据导入失败')
    } finally {
      setLoading(false)
    }
  }

  const columns = previewData.headers.map(h => ({ 
    title: h, 
    dataIndex: h, 
    key: h,
    ellipsis: true
  }))

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>数据导入</h2>
      
      <Card title="上传 Excel 文件" style={{ marginBottom: 24 }}>
        <Paragraph>
          请上传符合标准模板格式的 Excel 文件进行批量导入或更新项目。
        </Paragraph>
        <Upload
          accept=".xlsx"
          fileList={fileList}
          onChange={({ fileList }) => setFileList(fileList)}
          beforeUpload={handlePreview}
          maxCount={1}
        >
          <Button icon={<UploadOutlined />} disabled={previewLoading}>
            {previewLoading ? '正在解析...' : '选择 Excel 文件'}
          </Button>
        </Upload>
        <div style={{ marginTop: 12 }}>
          <Tag color="orange">单次限制：100条</Tag>
          <Tag color="blue">自动去重：按项目名称</Tag>
        </div>
      </Card>

      {previewData.data.length > 0 && (
        <Card title="预览解析数据 (前10条)" style={{ marginBottom: 24 }} extra={
          <Button type="primary" icon={<CloudUploadOutlined />} onClick={handleImport} loading={loading}>
            确认导入到系统
          </Button>
        }>
          <Table 
            columns={columns} 
            dataSource={previewData.data} 
            size="small" 
            pagination={false} 
            scroll={{ x: true }} 
            rowKey={(record, index) => index}
          />
        </Card>
      )}

      {importResult && (
        <Card title="导入结果报告" style={{ borderColor: '#52c41a' }}>
          {(() => {
            const results = importResult.results || []
            const errors = importResult.errors || []
            const summary = importResult.summary
            const successMessage = summary
              ? `操作完成：共识别 ${summary.total} 个项目，新建 ${summary.created}，版本更新 ${summary.versioned}，跳过 ${summary.skipped_identical}`
              : `操作完成：成功处理 ${results.length} 条记录`

            return (
              <div>
                <Alert 
                  message={successMessage} 
                  type="success" 
                  showIcon 
                  style={{ marginBottom: 16 }}
                  description={
                    <div>
                      {results.map((r, i) => (
                        <div key={i}>
                          <CheckCircleOutlined style={{ color: '#52c41a', marginRight: 8 }} />
                          项目: <b>{r.name}</b> - {r.action} (v{r.version})
                        </div>
                      ))}
                    </div>
                  }
                />
                {errors.length > 0 && (
                  <Alert 
                    message="部分记录处理失败" 
                    description={errors.map((e, i) => <div key={i}>{e}</div>)}
                    type="error" 
                    showIcon 
                  />
                )}
              </div>
            )
          })()}
          <Button style={{ marginTop: 16 }} onClick={() => setImportResult(null)}>关闭报告</Button>
        </Card>
      )}
    </div>
  )
}

export default Import
