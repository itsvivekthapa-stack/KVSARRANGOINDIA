import { describe, expect, it } from "vitest";
import { generateArrangement, type AttendanceEntry } from "./generator";
import { teacherCategory, TEACHERS } from "./timetable";

function teacherId(displayName: string): string {
  const teacher = TEACHERS.find((candidate) => candidate.displayName === displayName);
  if (!teacher) throw new Error(`Missing test teacher: ${displayName}`);
  return teacher.id;
}

function absent(...displayNames: string[]): AttendanceEntry[] {
  return displayNames.map((displayName) => ({
    teacherId: teacherId(displayName),
    status: "ABSENT",
  }));
}

describe("Saturday CCA arrangements", () => {
  it("keeps each bare CLA class separate and uses official class-teacher labels", () => {
    const result = generateArrangement(
      "2026-07-04",
      "SAT",
      8,
      absent("ANIL KUMAR MEENA", "MUKESH JOSHI"),
    );

    const anil = result.rows.find((row) => row.teacherId === teacherId("ANIL KUMAR MEENA"));
    const mukesh = result.rows.find((row) => row.teacherId === teacherId("MUKESH JOSHI"));

    for (const period of [7, 8]) {
      expect(anil?.cells[period]?.classLabel).toBe("X A (CCA)");
      expect(anil?.cells[period]?.substituteId).toBeTruthy();
      expect(mukesh?.cells[period]?.classLabel).toBe("X B (CCA)");
      expect(mukesh?.cells[period]?.substituteId).toBeTruthy();
      expect(anil?.cells[period]?.substituteId).not.toBe(mukesh?.cells[period]?.substituteId);
    }
  });

  it("retains Harpreet's XII A CCA and assigns only PGT substitutes", () => {
    const result = generateArrangement(
      "2026-07-04",
      "SAT",
      8,
      absent("HARPREET"),
    );
    const row = result.rows.find((candidate) => candidate.teacherId === teacherId("HARPREET"));

    for (const period of [7, 8]) {
      const cell = row?.cells[period];
      const substitute = TEACHERS.find((teacher) => teacher.id === cell?.substituteId);
      expect(cell?.classLabel).toBe("XII A (CCA)");
      expect(substitute && teacherCategory(substitute)).toBe("PGT");
    }
  });

  it("retains the Vijay and Anjali XI C practical fallback only for P7/P8", () => {
    const vijayResult = generateArrangement(
      "2026-07-04",
      "SAT",
      8,
      absent("VIJAY VERMA"),
    );
    const vijayRow = vijayResult.rows.find((row) => row.teacherId === teacherId("VIJAY VERMA"));
    expect(vijayRow?.cells[7]?.substituteId).toBe(teacherId("ANJALI VERMA"));
    expect(vijayRow?.cells[8]?.substituteId).toBe(teacherId("ANJALI VERMA"));
    expect(vijayRow?.cells[1]?.substituteId).not.toBe(teacherId("ANJALI VERMA"));
    expect(vijayRow?.cells[2]?.substituteId).not.toBe(teacherId("ANJALI VERMA"));
  });

  it("deduplicates XI C practical when Vijay and Anjali are both absent", () => {
    const result = generateArrangement(
      "2026-07-04",
      "SAT",
      8,
      absent("VIJAY VERMA", "ANJALI VERMA"),
    );

    for (const period of [7, 8]) {
      const cells = result.rows.flatMap((row) => row.cells[period] ? [row.cells[period]!] : []);
      const xiC = cells.filter((cell) => cell.rawClass === "XI C (PR)");
      expect(xiC).toHaveLength(1);
      const substitute = TEACHERS.find((teacher) => teacher.id === xiC[0].substituteId);
      expect(substitute && teacherCategory(substitute)).toBe("PGT");
    }
  });
});