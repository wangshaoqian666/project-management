import { Modal, Form, Input, message } from 'antd'
import { changePassword } from '../services/api'
import { useState } from 'react'

const ChangePasswordModal = ({ visible, onClose, force }) => {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)

  const handleOk = async () => {
    try {
      await form.validateFields()
      setLoading(true)
      const values = form.getFieldsValue()
      await changePassword(values)
      message.success('密码修改成功')
      form.resetFields()
      if (force) {
        localStorage.setItem('must_change_password', 'false')
        window.dispatchEvent(new Event('password-change-required'))
      }
      onClose()
    } catch (err) {
      if (err.errorFields) return // Form validation error
      message.error(err.response?.data?.error || '修改失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = () => {
    if (force) return
    form.resetFields()
    onClose()
  }

  return (
    <Modal
      title="修改密码"
      open={visible}
      onOk={handleOk}
      onCancel={handleCancel}
      confirmLoading={loading}
      closable={!force}
      maskClosable={!force}
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="current_password"
          label="当前密码"
          rules={[{ required: true, message: '请输入当前密码' }]}
        >
          <Input.Password />
        </Form.Item>
        <Form.Item
          name="new_password"
          label="新密码"
          rules={[
            { required: true, message: '请输入新密码' },
            { min: 8, message: '至少8位字符' },
            { pattern: /[a-z]/, message: '必须包含小写字母' },
            { pattern: /[A-Z]/, message: '必须包含大写字母' },
            { pattern: /\d/, message: '必须包含数字' }
          ]}
        >
          <Input.Password />
        </Form.Item>
        <Form.Item
          name="confirm_password"
          label="确认新密码"
          dependencies={['new_password']}
          rules={[
            { required: true, message: '请确认新密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('new_password') === value) {
                  return Promise.resolve()
                }
                return Promise.reject(new Error('两次输入的密码不一致'))
              },
            }),
          ]}
        >
          <Input.Password />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default ChangePasswordModal
