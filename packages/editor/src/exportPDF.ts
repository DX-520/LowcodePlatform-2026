import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

/**
 * 主导出：走浏览器打印管线。
 * 输出的是文字型 PDF —— 文字可选中、可检索、可被 ATS 解析，字体由浏览器做子集嵌入。
 * 打印对话框里选择「另存为 PDF」即可；边距选「无」，勾选「背景图形」。
 */
export const printResume = () =>
  new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener('afterprint', done);
      resolve();
    };
    window.addEventListener('afterprint', done);
    window.print();
  });

/**
 * 对比用：旧的截图方案。产物是图片型 PDF，文字不可选、体积大。
 * 保留它是为了跑实验（文字型 vs 图片型：体积、可检索性、字体嵌入）。
 */
export const exportImagePdf = async (element: HTMLElement, fileName: string = 'resume-image.pdf') => {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
  });

  const imgData = canvas.toDataURL('image/png');
  const imgWidth = 210; // A4 宽 210mm
  const pageHeight = 297; // A4 高 297mm
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  const pdf = new jsPDF('p', 'mm', 'a4');
  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(fileName);
};
