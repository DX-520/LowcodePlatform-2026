// packages/editor/src/App.tsx
import { Layout, Modal } from 'antd';
import { DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { LeftPanel } from './components/LeftPanel';
import { Canvas } from './components/Canvas';
import { useEditorStore } from './store';
import type { ComponentType } from '@lowcode/types';
import { RightPanel } from './components/RightPanel';
import { useState } from 'react';
import { useEffect } from 'react';
import { useRef } from 'react';
import { CanvasPreview } from './components/CanvasPreview';
import { PrintSheet } from './components/PrintSheet';
import { AIRewriteModal } from './components/AIRewriteModal';
// import { ExportHTML } from './components/ExportHTML';
// import {DebugPanel} from './components/DebugPanel'
import { printResume } from './exportPDF';
import { templateList } from '@lowcode/components';
import styles from './App.module.css'
import musicUrl from './assets/music/背景音乐.MP3';

const { Header, Sider, Content } = Layout;

function App() {
  // 【修复】只取简化版 Store 里有的方法
  const { addComponent, components, undo, redo, reorderComponents, setSelectedId, templateId, setTemplateId } = useEditorStore();
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [isRewriteOpen, setIsRewriteOpen] = useState(false);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 移动超过 6px 才算拖拽；只按下不移动就是点击（选中组件）。
  // 这样画布里的组件可以整块直接拖，不需要额外的拖动手柄。
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  // 播放/暂停背景音乐(原生 Audio,不带界面控件)
  const toggleMusic = () => {
    if (!audioRef.current) {
      const audio = new Audio(musicUrl);
      audio.loop = true; // 背景音乐循环播放
      audioRef.current = audio;
    }
    const audio = audioRef.current;
    if (audio.paused) {
      // 点击属于用户手势,一般不会被浏览器自动播放策略拦截
      audio.play()
        .then(() => setIsMusicPlaying(true))
        .catch(() => setIsMusicPlaying(false));
    } else {
      audio.pause();
      setIsMusicPlaying(false);
    }
  };

  // 组件卸载时停掉音乐,避免切页面后还在响
  useEffect(() => () => { audioRef.current?.pause(); }, []);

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
    if (activeId.startsWith('drag-')) {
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
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <Layout className={styles.contentAll} style={{ height: '100vh' }}>
        <Header className={styles.header} style={{  padding: '0 20px',  display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 className={styles.title} style={{ margin: 0, fontSize: '18px' }}>拖拽式简历生成器</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* 原生 button,样式(边框/背景/字体)留给用户自己配 */}
            <button
              type="button"
              onClick={toggleMusic}
              className={styles.musicBtn}
            >
              {isMusicPlaying ? '暂停背景音乐' : '播放背景音乐'}
            </button>
            <select
              className={styles.templateSelect}
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              title="切换简历模板（只换样式，内容不动）"
            >
              {templateList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button className={styles.exportBtn} onClick={() => setIsRewriteOpen(true)}>
              AI 改写
            </button>
            <button className={styles.exportBtn} onClick={async () => {
              // 导出前先取消选中，避免选中态被带进打印页
              useEditorStore.getState().setSelectedId(null);
              await new Promise(r => setTimeout(r, 60));
              await printResume();
            }}>
              导出 PDF
            </button>
          </div>
        </Header>

        <Layout style={{ background: 'transparent' }}>
          <Sider className={styles.left} width={250} style = {{ }}>
            <LeftPanel />
          </Sider>

          <Content className={styles.content} onClick={() => setSelectedId(null)} style={{ 
            // marginTop:'5px',
            // padding: '20px', 
            // background: '#ffffff', 
            overflow: 'auto', 
            // height: 'calc(100vh - 64px - 200px)' 
          }}>
            <Canvas />
          </Content>

          <Sider className={styles.right} width={360} style={{ height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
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

        {/* 打印专用渲染层（屏幕上不可见） */}
        <PrintSheet components={components} />

        <AIRewriteModal open={isRewriteOpen} onClose={() => setIsRewriteOpen(false)} />
      </Layout>
    </DndContext>
  );
}

export default App;