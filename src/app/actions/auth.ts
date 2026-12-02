"use server";
import { redirect } from "next/navigation";
import { authenticate, changeOwnPassword, registerUser } from "@/server/auth";
import { endSession, requireUser, startSession } from "@/server/session";
import { str, toErrorState, type ActionState } from "./result";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authenticate(str(fd, "nickname"), str(fd, "password"));
    await startSession(user.id);
  } catch (e) {
    return toErrorState(e);
  }
  redirect("/");
}

export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    if (str(fd, "password") !== str(fd, "password2")) return { error: "パスワード(確認)が一致しません" };
    const user = await registerUser({
      inviteCode: str(fd, "inviteCode"),
      nickname: str(fd, "nickname"),
      password: str(fd, "password"),
    });
    await startSession(user.id);
  } catch (e) {
    return toErrorState(e);
  }
  redirect("/");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await requireUser();
    if (str(fd, "next") !== str(fd, "next2")) return { error: "新しいパスワード(確認)が一致しません" };
    await changeOwnPassword(user.id, str(fd, "current"), str(fd, "next"));
    return { ok: "パスワードを変更しました" };
  } catch (e) {
    return toErrorState(e);
  }
}
