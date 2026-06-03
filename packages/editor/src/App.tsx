// packages/editor/src/App.tsx
import { Layout, Button,  Modal } from 'antd';
import { DndContext } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { LeftPanel } from './components/LeftPanel';
import { Canvas } from './components/Canvas';
import { useEditorStore } from './store';
import type { ComponentType } from '@lowcode/types';
import { RightPanel } from './components/RightPanel';
import { useState } from 'react';
import { useEffect } from 'react';
import { CanvasPreview } from './components/CanvasPreview';
// import { ExportHTML } from './components/ExportHTML'; 
// import {DebugPanel} from './components/DebugPanel'
import { exportPDF } from './exportPDF';

const { Header, Sider, Content } = Layout;

function App() {
  // 【修复】只取简化版 Store 里有的方法
  const { addComponent, components, undo, redo, reorderComponents, setSelectedId } = useEditorStore();
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  // 监听键盘事件
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Z 撤销
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      // Ctrl+Shift+Z 或 Ctrl+Y 重做
      if (((e.ctrlKey || e.metaKey) && (e.key === 'z'||e.key === 'Z') && e.shiftKey) || ((e.ctrlKey || e.metaKey) && e.key === 'y')) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // 处理拖拽结束
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;


    // 【逻辑分支 1】如果是在画布内部排序 (activeId 是组件 ID)
    if (activeId !== overId && components.find((c) => c.id === activeId)) {
      const oldIndex = components.findIndex((c) => c.id === activeId);
      const newIndex = components.findIndex((c) => c.id === overId);
      reorderComponents(oldIndex, newIndex);
      return;
    }


    // 【逻辑分支 2】如果是从左侧面板拖进来新组件 (原来的逻辑)
    if (over.id === 'canvas-drop-zone' && activeId.startsWith('drag-')) {
      const type = active.data.current?.type as ComponentType;
      if (type) {
        const newComponent = {
          id: `${type}-${Date.now()}`,
          type: type,
          props: {},
        };
        addComponent(newComponent);
        // console.log(newComponent)
      }
    }
  };

  // 导出 HTML
  // const handleExportHTML = () => {
  //   const currentComponents = useEditorStore.getState().components;
  //   let htmlContent = '<!DOCTYPE html><html><head><style>body { font-family: sans-serif; padding: 20px; }</style></head><body>';
    
  //   currentComponents.forEach(comp => {
  //     if (comp.type === 'Button') {
  //       htmlContent += `<button style="padding: 8px 16px;">${comp.props.children || '按钮'}</button><br/><br/>`;
  //     }
  //     if (comp.type === 'Input') {
  //       htmlContent += `<input placeholder="${comp.props.placeholder || ''}" style="padding: 8px; width: 200px;" /><br/><br/>`;
  //     }
  //     if (comp.type === 'Text') {
  //       htmlContent += `<p>${comp.props.content || ''}</p>`;
  //     }
  //     if (comp.type === 'Image') {
  //       htmlContent += `<img src="${comp.props.src || 'https://via.placeholder.com/200'}" style="max-width: 300px;" /><br/><br/>`;
  //     }
  //   });
    
  //   htmlContent += '</body></html>';
  //   const blob = new Blob([htmlContent], { type: 'text/html' });
  //   const url = URL.createObjectURL(blob);
  //   const a = document.createElement('a');
  //   a.href = url;
  //   a.download = 'index.html';
  //   a.click();
  // };

  return (
    <DndContext onDragEnd={handleDragEnd}>
      <Layout style={{ height: '100vh' }} onClick={() => setSelectedId(null)}>
        <Header style={{ backgroundColor:'#ffffff' , padding: '0 20px', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>拖拽式简历生成器</h2>
          <Button type="primary" onClick={async () => {
            const paper = document.getElementById('resume-paper');
            if (paper) {
              // 导出前先取消选中，避免蓝色边框被一起导出
              useEditorStore.getState().setSelectedId(null);
              // 等 React 重新渲染后再截图
              await new Promise(r => setTimeout(r, 100));
              await exportPDF(paper);
            }
          }}>
            导出为 PDF
          </Button>
        </Header>

        <Layout style={{ }}>
          <Sider width={250} style = {{ borderRight: '1px solid #eee'}}>
            <LeftPanel />
          </Sider>

          <Content style={{ 
            marginTop:'5px',
            // padding: '20px', 
            // background: '#ffffff', 
            overflow: 'auto', 
            // height: 'calc(100vh - 64px - 200px)' 
          }}>
            <Canvas />
          </Content>

          <Sider width={300} style={{ backgroundColor:'#ffffff' , height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
             <RightPanel />
          </Sider>
        </Layout>

        {/* <Footer style={{ background: '#141414', padding: '10px 20px', height: '200px', overflow: 'auto' }}>
          <h4 style={{ color: '#fff', marginBottom: '10px' }}>Schema JSON (调试用):</h4>
          
          <DebugPanel/>
        </Footer> */}

        {/* 【修复】预览逻辑直接写在这里，不引用单独的 CanvasPreview 文件 */}
        <Modal
          title="页面预览"
          open={isPreviewModalOpen}
          onCancel={() => setIsPreviewModalOpen(false)}
          footer={null}
          width={800}
          style={{ top: 20 }}
        >
          <CanvasPreview />
        </Modal>
      </Layout>
    </DndContext>
  );
}

export default App;