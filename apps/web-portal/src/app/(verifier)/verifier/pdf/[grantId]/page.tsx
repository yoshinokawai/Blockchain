"use client";

import { useParams } from "next/navigation";
import { PdfGrantView } from "@/components/features/PdfGrantView";

export default function VerifierPdfGrantPage() {
  const params = useParams<{ grantId: string }>();
  return <PdfGrantView grantId={params?.grantId ?? ""} />;
}
