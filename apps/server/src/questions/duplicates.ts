import { prisma } from "../config/database";
import { normalizeText } from "./text";

export interface DuplicateAuditReport {
  totalActiveScanned: number;
  exactTextDuplicates: number;
  reorderedOptionDuplicates: number;
  nearDuplicatePairsSample: Array<{
    questionA: string;
    questionB: string;
    reason: string;
  }>;
}

export async function auditQuestionDuplicates(): Promise<DuplicateAuditReport> {
  const questions = await prisma.question.findMany({
    where: { isActive: true },
    select: {
      id: true,
      text: true,
      textHash: true,
      reviewStatus: true,
      options: { select: { text: true } },
    },
  });

  const byText = new Map<string, typeof questions>();
  const byTextAndOpts = new Map<string, typeof questions>();

  for (const q of questions) {
    const normText = normalizeText(q.text);
    const list1 = byText.get(normText) ?? [];
    list1.push(q);
    byText.set(normText, list1);

    const sortedOpts = q.options
      .map((o) => normalizeText(o.text))
      .sort()
      .join("|");
    const comboKey = `${normText}::${sortedOpts}`;
    const list2 = byTextAndOpts.get(comboKey) ?? [];
    list2.push(q);
    byTextAndOpts.set(comboKey, list2);
  }

  let exactTextDuplicates = 0;
  let reorderedOptionDuplicates = 0;
  const nearDuplicatePairsSample: DuplicateAuditReport["nearDuplicatePairsSample"] = [];

  for (const group of byText.values()) {
    if (group.length > 1) {
      exactTextDuplicates += group.length - 1;
      if (nearDuplicatePairsSample.length < 10) {
        nearDuplicatePairsSample.push({
          questionA: group[0]!.text,
          questionB: group[1]!.text,
          reason: "Same normalized question text",
        });
      }
    }
  }

  for (const group of byTextAndOpts.values()) {
    if (group.length > 1) {
      reorderedOptionDuplicates += group.length - 1;
    }
  }

  return {
    totalActiveScanned: questions.length,
    exactTextDuplicates,
    reorderedOptionDuplicates,
    nearDuplicatePairsSample,
  };
}
