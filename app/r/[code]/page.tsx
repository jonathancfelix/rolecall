import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/errors";
import { getRoomStateByCode } from "@/lib/rooms";
import type { RoomState } from "@/lib/types";
import { RoomClient } from "./room-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PageProps {
  params: Promise<{ code: string }>;
}

async function loadRoom(code: string): Promise<RoomState | null> {
  try {
    return await getRoomStateByCode(code);
  } catch (error) {
    if (error instanceof ApiError && error.code === "ROOM_NOT_FOUND") {
      return null;
    }
    throw error;
  }
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { code } = await params;
  const state = await loadRoom(code);
  if (!state) return { title: "Room not found" };
  return {
    title: state.room.title,
    description: `Join ${state.room.title} on RoleCall and rank your top three roles.`,
  };
}

export default async function RoomPage({ params }: PageProps) {
  const { code } = await params;
  const initial = await loadRoom(code);
  if (!initial) notFound();

  return <RoomClient initial={initial} code={initial.room.code} />;
}
