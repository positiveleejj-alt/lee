"use client";

import { useRef } from "react";
import { ROLE_LABEL, type UserRole } from "@/lib/types";
import { updateRole } from "./actions";

const ROLES: UserRole[] = ["admin", "accountant", "viewer"];

export function RoleSelect({ userId, value }: { userId: string; value: UserRole }) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={updateRole}>
      <input type="hidden" name="user_id" value={userId} />
      <select
        name="role"
        defaultValue={value}
        className="input w-32 py-1 text-xs"
        onChange={() => formRef.current?.requestSubmit()}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    </form>
  );
}
