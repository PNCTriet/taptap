/** The two-line cheer above a finished photo (Nhi's 2112.ai, artboards 4 to 7). */
export function resultMessage(done: number, total: number, animalNameVi: string): [string, string] {
  const name = animalNameVi.toLowerCase();
  const left = Math.max(0, total - done);
  if (left === 0) return [`Hoàn thành chuồng ${name},`, "cố lên về đích rồi!"];
  if (done <= 1) return ["Đã hoàn thành chặng đầu tiên,", "chúng tui mừng cho bạn!"];
  // Near the end, always count down.
  if (left > 3 && done % 2 === 0) return ["Đã check-in thành công với", `${name}, đi tiếp thôi nào!`];
  return ["Ảnh trông ngầu đấy,", `còn ${String(left).padStart(2, "0")} chuồng nữa thôi!`];
}
