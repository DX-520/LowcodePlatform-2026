// packages/editor/src/components/RightPanel.tsx
import { useEditorStore } from '../store';
import { useMemo } from 'react';
import { DynamicForm } from './DynamicForm';
import {componentRegistry} from '@lowcode/components'
import styles from './RightPanel.module.css'

export const RightPanel = () => {
  const { components, selectedId, updateComponentProps } = useEditorStore();
  
  const selectedComponent = useMemo(() => {
    return components.find((c) => c.id === selectedId);
  }, [components, selectedId]);

  // 没选中组件时，只显示提示
  if (!selectedComponent) {
    return (
      <div className={styles.panel} style={{  padding: '20px' }}>
        <h3 className={styles.title}>属性配置</h3>
        <p className={styles.hint}>请点击画布上的组件</p>
      </div>
    );
  }

  return (
    <div className={styles.panel} style={{ padding: '20px', height: '100%', boxSizing: 'border-box', overflowY: 'auto' }}>
      <h3 className={styles.title}>属性配置</h3>
      <div className={styles.selected}>当前组件：{selectedComponent.type}</div>
      <DynamicForm
        propDefs={componentRegistry[selectedComponent.type]?.propDefs || []}
        currentProps={selectedComponent.props}
        onPropsChange={(newProps) => updateComponentProps(selectedComponent.id, newProps)}
      />
    </div>
  );
};