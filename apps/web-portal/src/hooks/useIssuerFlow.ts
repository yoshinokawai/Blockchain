"use client";

import { useState } from "react";
import { encryptPdf, generateCredentialKey } from "@ed-blockchain/storage-crypto";

export interface IssuerEncryptionPreview {
  readonly fileName: string;
  readonly ciphertextChars: number;
  readonly ivPreview: string;
  readonly keyPreview: string;
}

export function useIssuerFlow() {
  const [studentName, setStudentName] = useState("");
  const [studentWallet, setStudentWallet] = useState("");
  const [major, setMajor] = useState("Khoa học Máy tính");
  const [graduationYear, setGraduationYear] = useState("2026");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [preview, setPreview] = useState<IssuerEncryptionPreview | null>(null);

  async function runLocalEncryptionDemo(e: React.FormEvent) {
    e.preventDefault();
    setIsEncrypting(true);
    try {
      const key = await generateCredentialKey();
      const fileName = `${(studentName || "diploma").replace(/\s+/g, "-").toLowerCase()}.pdf`;
      const dummyPdf = new TextEncoder().encode(
        `%PDF-1.7 ED-Blockchain Diploma | Student: ${studentName} | Wallet: ${studentWallet} | Major: ${major} | Year: ${graduationYear}`
      );
      const envelope = await encryptPdf(dummyPdf, fileName, key);
      setPreview({
        fileName: envelope.originalFileName,
        ciphertextChars: envelope.ciphertextBase64Url.length,
        ivPreview: envelope.ivBase64Url,
        keyPreview: `${key.slice(0, 12)}...${key.slice(-6)}`
      });
    } finally {
      setIsEncrypting(false);
    }
  }

  return {
    studentName,
    setStudentName,
    studentWallet,
    setStudentWallet,
    major,
    setMajor,
    graduationYear,
    setGraduationYear,
    isEncrypting,
    preview,
    runLocalEncryptionDemo
  };
}
