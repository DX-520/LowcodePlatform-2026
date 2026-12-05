// 资源文件类型声明
// vite/client 已内置小写 *.mp3 等声明,这里补充大写 .MP3(文件名是"背景音乐.MP3")
declare module '*.MP3' {
  const src: string;
  export default src;
}
