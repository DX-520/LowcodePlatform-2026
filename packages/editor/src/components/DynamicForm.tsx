import { Form, Input, Button, Checkbox } from 'antd'
import { useEffect, useRef } from 'react'
import type { PropDef } from '@lowcode/components'

const blue = '#8fd3ff'
const blueDim = '#7fc8ff'

const UploadInput = ({
  value,
  onChange,
  placeholder,
}: {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
}) => {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (reader.result) onChange(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Button size="small" onClick={() => inputRef.current?.click()}>
        {value ? '重新上传' : placeholder || '上传文件'}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      {value ? (
        <img
          src={value}
          alt="预览"
          style={{
            width: 42,
            height: 42,
            objectFit: 'cover',
            border: '1px solid rgba(0, 170, 255, 0.4)',
            borderRadius: 4,
          }}
        />
      ) : (
        <span style={{ color: 'rgba(150, 200, 230, 0.5)', fontSize: 12 }}>未上传</span>
      )}
    </div>
  )
}

const DynamicListEditor = ({
  label,
  value,
  itemFields,
  onChange,
}: {
  label: string
  value: any[]
  itemFields: Array<{ name: string; label: string; type: 'Input' | 'Input.TextArea'; placeholder?: string }>
  onChange: (newValue: any[]) => void
}) => {
  const safeValue = Array.isArray(value) ? value : []

  const handleAdd = () => {
    const newItem: any = {}
    itemFields.forEach((f) => {
      newItem[f.name] = ''
    })
    onChange([...safeValue, newItem])
  }

  const handleDelete = (index: number) => {
    onChange(safeValue.filter((_, i) => i !== index))
  }

  const handleItemChange = (index: number, fieldName: string, fieldValue: string) => {
    onChange(
      safeValue.map((item, i) => {
        if (i === index) return { ...item, [fieldName]: fieldValue }
        return item
      })
    )
  }

  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ color: blue, fontSize: 12 }}>
          {safeValue.length ? `${safeValue.length} 条` : '暂无内容'}
        </span>
        <Button size="small" onClick={handleAdd}>
          + 添加{label}
        </Button>
      </div>

      {safeValue.map((item, idx) => (
        <div
          key={idx}
          style={{
            border: '1px solid rgba(0, 170, 255, 0.28)',
            borderRadius: 6,
            padding: 10,
            marginBottom: 8,
            background: 'rgba(8, 28, 56, 0.45)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ color: blueDim, fontSize: 12 }}>第 {idx + 1} 条</span>
            <Button danger size="small" onClick={() => handleDelete(idx)}>
              删除
            </Button>
          </div>

          {itemFields.map((f) => (
            <div key={f.name} style={{ marginBottom: 8 }}>
              <div style={{ color: blue, fontSize: 12, marginBottom: 4 }}>{f.label}</div>
              {f.type === 'Input.TextArea' ? (
                <Input.TextArea
                  rows={3}
                  value={item[f.name] ?? ''}
                  placeholder={f.placeholder}
                  onChange={(e) => handleItemChange(idx, f.name, e.target.value)}
                  style={{ width: '100%' }}
                />
              ) : (
                <Input
                  value={item[f.name] ?? ''}
                  placeholder={f.placeholder}
                  onChange={(e) => handleItemChange(idx, f.name, e.target.value)}
                  style={{ width: '100%' }}
                />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

interface DynamicFromProps {
  propDefs: PropDef[]
  currentProps: Record<string, any>
  onPropsChange: (newProps: Record<string, any>) => void
}

export const DynamicForm = ({ propDefs, currentProps, onPropsChange }: DynamicFromProps) => {
  const [form] = Form.useForm()

  useEffect(() => {
    form.setFieldsValue(currentProps)
  }, [currentProps, form])

  const handleValuesChange = (_changed: any, allValues: any) => {
    onPropsChange(allValues)
  }

  return (
    <Form form={form} layout="vertical" size="small" onValuesChange={handleValuesChange}>
      {propDefs.map((def) => {
        // 自定义控件自己管理值，不挂 Form.Item 的 name，避免 antd 注入的 value/onChange 覆盖我们的逻辑
        if (def.type === 'DynamicList') {
          return (
            <Form.Item key={def.name} label={def.label}>
              <DynamicListEditor
                label={def.label}
                value={currentProps[def.name] || []}
                itemFields={def.itemFields || []}
                onChange={(newItems) => onPropsChange({ ...currentProps, [def.name]: newItems })}
              />
            </Form.Item>
          )
        }

        if (def.type === 'Upload') {
          return (
            <Form.Item key={def.name} label={def.label}>
              <UploadInput
                value={currentProps[def.name] || ''}
                onChange={(value) => onPropsChange({ ...currentProps, [def.name]: value })}
                placeholder={def.placeholder}
              />
            </Form.Item>
          )
        }

        return (
          <Form.Item
            key={def.name}
            label={def.label}
            name={def.name}
            valuePropName={def.type === 'Checkbox' ? 'checked' : 'value'}
          >
            {def.type === 'Input.TextArea' ? (
              <Input.TextArea rows={3} placeholder={def.placeholder} />
            ) : def.type === 'Checkbox' ? (
              <Checkbox>{def.placeholder || '启用'}</Checkbox>
            ) : (
              <Input placeholder={def.placeholder} />
            )}
          </Form.Item>
        )
      })}
    </Form>
  )
}
