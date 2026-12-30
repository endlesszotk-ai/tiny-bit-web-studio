export interface ProofImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export const lineOrderingProofCaption =
  "ภาพจากระบบที่ใช้งานจริง (ปิดบังข้อมูลส่วนบุคคลแล้ว)";

export const lineOrderingProofNote =
  "ภาพหน้าจอจากระบบจริงของร้าน Kradok Matcha (ปิดบังข้อมูลลูกค้าและ QR แล้ว) — แยกจากแท็บเดโมบนเว็บพอร์ตที่ใช้ข้อมูลตัวอย่างในเบราว์เซอร์";

// Showcase copy: the real-system screenshots are not included, so the lists are empty and no gallery renders.
export const lineOrderingProofImages: readonly ProofImage[] = [];

export const kradokPosProofCaption =
  "ภาพจากระบบช่วงทดลองใช้งาน (ปิดบังข้อมูลส่วนบุคคลแล้ว)";

export const kradokPosProofImages: readonly ProofImage[] = [];
