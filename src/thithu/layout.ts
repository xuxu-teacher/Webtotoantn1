// Sắp xếp đề cho từng học sinh: giữ thứ tự phần I → II → III → tự luận, trộn câu trong phần
// (các câu cùng một đoạn đọc hiểu đi liền nhau thành một khối), trộn phương án A–D.
import { seededShuffle } from './api'
import type { Question, QuestionPart } from './types'
import { PART_ORDER, ROMAN } from './types'

export interface Placed {
  q: Question
  /** số thứ tự câu trong phần (Câu 1, Câu 2… của từng phần, như đề Bộ) */
  no: number
  partNo: string // 'I' | 'II'…
  /** thứ tự hiển thị các phương án (key gốc) */
  optKeys: string[]
  /** đoạn đọc hiểu cần hiện ngay trước câu này */
  passageBefore?: string
}

export function placeQuestions(questions: Question[], seed: string, shuffleQ: boolean, shuffleOpt: boolean): Placed[] {
  const parts = PART_ORDER.filter((p) => questions.some((q) => q.part === p))
  const out: Placed[] = []
  parts.forEach((part: QuestionPart, pi) => {
    const qs = questions.filter((q) => q.part === part)
    // gom khối: các câu liên tiếp cùng passage
    const groups: Question[][] = []
    for (const q of qs) {
      const last = groups[groups.length - 1]
      if (q.passage && last && last[0].passage === q.passage) last.push(q)
      else groups.push([q])
    }
    const ordered = shuffleQ ? seededShuffle(groups, `${seed}:${part}`) : groups
    let no = 0
    for (const g of ordered) {
      g.forEach((q, i) => {
        no++
        const keys = q.options.map((o) => o.key)
        out.push({
          q,
          no,
          partNo: ROMAN[pi],
          optKeys: q.part === 'mcq' && shuffleOpt ? seededShuffle(keys, `${seed}:${q.id}`) : keys,
          passageBefore: i === 0 && q.passage ? q.passage : undefined,
        })
      })
    }
  })
  return out
}

/** Nhãn hiển thị phương án theo vị trí: A, B, C, D */
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
