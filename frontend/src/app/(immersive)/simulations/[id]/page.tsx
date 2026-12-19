"use client";

import { useParams } from "next/navigation";
import { SimulationRoom } from "@/components/simulation/SimulationRoom";

export default function SimulationPage() {
  const { id } = useParams<{ id: string }>();
  return <SimulationRoom simulationId={id} />;
}
