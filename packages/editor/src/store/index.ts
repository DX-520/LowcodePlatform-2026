// packages/editor/src/store/index.ts
import { create } from 'zustand';
import type { EditorState, ComponentSchema } from '@lowcode/types';
import { arrayMove } from '@dnd-kit/sortable';

// 撤销功能

interface HistoryState {
  past: ComponentSchema[][]; // 过去的状态
  future: ComponentSchema[][]; // 未来的状态（用于重做）
}

// 保存到本地
const saveToLocalStorage = (components: ComponentSchema[]) => {
  try {
    localStorage.setItem('resume-data', JSON.stringify(components));
  } catch (e) {
    console.warn('保存到本地失败', e);
  }
};

// 从本地读取
const loadFromLocalStorage = (): ComponentSchema[] => {
  try {
    const data = localStorage.getItem('resume-data');
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.warn('读取本地数据失败', e);
    return [];
  }
};

// 模板 id 单独存一个 key：切换模板不进撤销栈，也不碰简历内容
const TEMPLATE_KEY = 'resume-template';
const DEFAULT_TEMPLATE_ID = 'minimal';

const loadTemplateId = (): string => {
  try {
    return localStorage.getItem(TEMPLATE_KEY) || DEFAULT_TEMPLATE_ID;
  } catch (e) {
    console.warn('读取模板设置失败', e);
    return DEFAULT_TEMPLATE_ID;
  }
};

const saveTemplateId = (id: string) => {
  try {
    localStorage.setItem(TEMPLATE_KEY, id);
  } catch (e) {
    console.warn('保存模板设置失败', e);
  }
};
export const useEditorStore = create<EditorState  & HistoryState>((set, get) => ({ //这个箭头函数没看懂
  // 初始数据
  components: loadFromLocalStorage(),
  selectedId: null,

  // 当前模板（只变样式，不动 components）
  templateId: loadTemplateId(),
  setTemplateId: (id) => {
    set({ templateId: id });
    saveTemplateId(id);
  },

  // 历史
  past: [],
  // 未来
  future: [],

  // 【核心】把当前状态推入历史栈的辅助函数
  pushHistory: () => {
    const { components, past } = get();
    set({
      past: [...past, [...components]], // 保存当前状态的副本
      future: [], // 只要有新操作，就清空未来栈
    });
  },

  // 1. 新增组件
  addComponent: (component) => {
     get().pushHistory(); // 【新增】操作前先记录历史
    set ((state) => ({
      components:[...state.components,component]
    }))
    saveToLocalStorage(get().components);
  },

  // 2. 设置选中的组件
  setSelectedId: (id) => {
    set({ selectedId: id });
  },

  // 3. 修改组件的属性
  updateComponentProps: (id, props) => {
    get().pushHistory(); // 【新增】操作前先记录历史
    set((state) => ({
      components: state.components.map((comp) => {
        if (comp.id === id) {
          // 这一行真的看不懂
          return { ...comp, props: { ...comp.props, ...props } };
        }
        return comp;
      })
    }));
    saveToLocalStorage(get().components);
  },

  // 4. 删除组件
  deleteComponent: (id) => {
    get().pushHistory(); // 【新增】操作前先记录历史
    set((state) => ({
      components: state.components.filter((comp) => comp.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    }));
    saveToLocalStorage(get().components);
  },

  // 撤销
  undo: ()=>{
    const {past ,components:currentComponents} = get()
    if(past.length === 0) return
    const previous = past[past.length - 1]
    const newPast = past.slice(0,past.length-1)
    set({
      components:previous,
      past : newPast,
      future : [currentComponents,...get().future],
      selectedId : null
    })
    saveToLocalStorage(get().components);
  },

  // 重做
  redo: ()=>{
    const {future, components: currentComponents} = get()
    if (future.length === 0) return 
    const next = future[0]
    const newFuture = future.slice(1)
    
    set({
      components:next,
      past: [...get().past, currentComponents],
      future: newFuture,
      selectedId: null
    })
    saveToLocalStorage(get().components);
  },

  // 5. 排序  
   reorderComponents: (oldIndex: number, newIndex: number) => {
    get().pushHistory(); // 排序也要记录历史，支持撤销
    set((state) => ({
      components: arrayMove(state.components, oldIndex, newIndex),
    }));
    saveToLocalStorage(get().components);
  },
}));
