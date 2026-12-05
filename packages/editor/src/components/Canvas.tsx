// packages/editor/src/components/Canvas.tsx
import { useDroppable } from '@dnd-kit/core';
import { useEditorStore } from '../store';
import { Button, Input, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import type { ComponentSchema } from '@lowcode/types';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { componentRegistry, getTemplate } from '@lowcode/components';
import { PAPER } from '../paper';

const { Paragraph } = Typography;

// --------------------------------------------------
// SortableItem：整块内容可拖拽；点击选中交给 PointerSensor 的移动阈值区分
// --------------------------------------------------
const SortableItem = ({
  id,
  children,
  isSelected,
  onClick,
}: {
  id: string;
  children: React.ReactNode;
  isSelected: boolean;
  onClick: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 999 : 'auto',
    position: 'relative' as const,
    width: '100%',
    // 选中态用 inset 阴影画指示条，不占布局宽度 → 预览和 PDF 排版一致
    boxShadow: isSelected ? 'inset 3px 0 0 #374151' : 'none',
    backgroundColor: isSelected ? '#f9fafb' : 'transparent',
    borderRadius: '0 4px 4px 0',
    boxSizing: 'border-box' as const,
    cursor: 'grab',
    touchAction: 'none' as const,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </div>
  );
};


// --------------------------------------------------
// Canvas 主组件
// --------------------------------------------------
export const Canvas = () => {
  const { components, selectedId, setSelectedId, deleteComponent, templateId } = useEditorStore();
  const template = getTemplate(templateId);
  const [scale, setScale] = useState(1);
  const [paperHeight, setPaperHeight] = useState<number>(PAPER.height);
  const paperRef = useRef<HTMLDivElement | null>(null);

  const { setNodeRef } = useDroppable({
    id: 'canvas-drop-zone',
  });

  // 纸张高度跟随内容：超出 A4 的部分在画布里也要看得见、能编辑
  useEffect(() => {
    const el = paperRef.current;
    if (!el) return;
    const update = () => setPaperHeight(Math.max(PAPER.height, Math.ceil(el.offsetHeight)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 计算缩放比例，让 A4 纸适配视口高度
  useEffect(() => {
    const calcScale = () => {
      const headerH = 64;
      const padding = 64; // 24 顶部留白 + 40 底部余量
      const available = window.innerHeight - headerH - padding;
      setScale(Math.min(1, available / PAPER.height));
    };
    calcScale();
    window.addEventListener('resize', calcScale);
    return () => window.removeEventListener('resize', calcScale);
  }, []);

  // 监听键盘删除键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' && selectedId) {
        deleteComponent(selectedId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, deleteComponent]);

  // 纯渲染函数：不再处理点击、边框，只返回组件内容
  const renderComponent = (comp: ComponentSchema) => {
    // 1. 先从注册表找新简历组件
    const module = componentRegistry[comp.type];
    if (module) {
      // 把当前模板的样式传下去：内容不变，只换皮
      return module.render(comp, { styles: template.styles });
    }

    // 2. 旧通用组件的渲染（保留原有逻辑，但不再套任何外层 div）
    switch (comp.type) {
      case 'Button':
        return <Button {...comp.props}>{comp.props.children || '按钮'}</Button>;
      case 'Input':
        return (
          <Input
            {...comp.props}
            placeholder={comp.props.placeholder || '输入框'}
            style={{ width: 200 }}
          />
        );
      case 'Text':
        return <Paragraph {...comp.props}>{comp.props.content || '这是一段文本'}</Paragraph>;
      case 'Image':
        return (
          <img
            {...comp.props}
            src={comp.props.src || 'https://via.placeholder.com/200'}
            alt="组件"
            style={{ maxWidth: '300px' }}
          />
        );
      case 'Title':
        return (
          <h2 {...comp.props} style={{ color: comp.props.color }}>
            {comp.props.title || '标题'}
          </h2>
        );
      default:
        return null;
    }
  };

  const componentIds = components.map((c) => c.id);

  return (
    <div
      style={{
        minHeight: '100%',
        paddingTop: 24,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
      }}
    >
      {/* 外层容器：高度跟随缩放后的纸张 */}
      <div
        style={{
          width: PAPER.width * scale,
          height: paperHeight * scale,
          overflow: 'visible',
        }}
      >
        {/* 纸张：高度随内容增长，不再裁掉超出 A4 的部分 */}
        <div
          id="resume-paper"
          data-template={template.id}
          ref={(node) => {
            setNodeRef(node);
            paperRef.current = node;
          }}
          style={{
            ...template.styles.page,
            width: PAPER.width,
            minHeight: PAPER.height,
            position: 'relative',
            background: '#ffffff',
            boxShadow: '0 -2px 8px rgba(0,0,0,0.06), 0 2px 12px rgba(0,0,0,0.1)',
            padding: PAPER.padding,
            boxSizing: 'border-box',
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            transition: 'box-shadow 0.2s',
          }}
        >
          {paperHeight > PAPER.height + 4 && (
            <>
              <div
                style={{
                  position: 'absolute',
                  top: PAPER.height,
                  left: 0,
                  right: 0,
                  borderTop: '2px dashed #ff4d4f',
                  pointerEvents: 'none',
                  zIndex: 20,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: PAPER.height + 6,
                  right: 0,
                  background: 'rgba(255, 77, 79, 0.12)',
                  color: '#cf1322',
                  fontSize: 12,
                  padding: '2px 8px',
                  borderRadius: 4,
                  pointerEvents: 'none',
                  zIndex: 20,
                }}
              >
                超出 A4 一页 {paperHeight - PAPER.height}px，打印会另起一页
              </div>
            </>
          )}

          {components.length === 0 ? (
            <p style={{ color: '#999', textAlign: 'center' }}>请把左侧组件拖拽到这里</p>
          ) : (
            <SortableContext items={componentIds} strategy={verticalListSortingStrategy}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {components.map((comp) => (
                  <SortableItem
                    key={comp.id}
                    id={comp.id}
                    isSelected={selectedId === comp.id}
                    onClick={() => setSelectedId(comp.id)}
                  >
                    {renderComponent(comp)}
                  </SortableItem>
                ))}
              </div>
            </SortableContext>
          )}
        </div>
      </div>
    </div>
  );
};