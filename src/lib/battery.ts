// ═══════════════════════════════════════════════════════════════════════
//  แบต LiFePO4 12V (4S) — แปลง % → แรงดันโดยประมาณ
//  เป็นสูตรย้อนกลับของ voltageToPercentLFP() ใน SmartMailbox_Main.ino
//  ใช้เฉพาะตอนที่ firmware ยังไม่ได้ส่งค่าแรงดันจริงมา (firmware < v2.5)
// ═══════════════════════════════════════════════════════════════════════

export function percentToVoltageLFP(p: number): number {
  if (p >= 100) return 14.4;
  if (p >= 90) return 14.0 + (p - 90) / 25;
  if (p >= 80) return 13.6 + (p - 80) / 25;
  if (p >= 60) return 13.2 + (p - 60) / 50;
  if (p >= 30) return 12.8 + (p - 30) / 75;
  if (p >= 10) return 12.0 + (p - 10) / 25;
  if (p > 0) return 10.0 + p / 5;
  return 0;
}
