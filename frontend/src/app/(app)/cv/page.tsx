import type { Metadata } from "next";
import { CvUploader } from "@/components/cv/CvUploader";

export const metadata: Metadata = { title: "Mon CV" };

export default function CvPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">Mon CV</h1>
      <p className="mb-8 mt-3 max-w-2xl text-slate-400">Importez votre CV au format PDF. Il n&apos;est accessible qu&apos;à vous.</p>
      <CvUploader />
    </>
  );
}
