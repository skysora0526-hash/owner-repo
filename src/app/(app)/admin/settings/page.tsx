import { getGameSettings, gameSettingFields, getSettings } from "@/server/settings";
import { saveGameSettingsAction, saveSettingsAction } from "@/app/actions/admin";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { GAMES } from "@/games/registry";

export const dynamic = "force-dynamic";

export default async function AdminSettings() {
  const s = await getSettings();
  const games = await Promise.all(
    GAMES.map(async (g) => ({ game: g, fields: gameSettingFields(g.id), values: await getGameSettings(g.id) })),
  );
  return (
    <div className="space-y-4">
      <h1 className="h1">設定</h1>
      <ActionForm action={saveSettingsAction} className="card space-y-3">
        <h2 className="h2">基本</h2>
        <label className="block">
          <span className="label">新規登録時の初期ポイント</span>
          <input name="initialPoints" className="input" inputMode="numeric" defaultValue={s.initialPoints} />
        </label>
        <label className="block">
          <span className="label">ログインボーナス（1日1回・0で停止）</span>
          <input name="loginBonus" className="input" inputMode="numeric" defaultValue={s.loginBonus} />
        </label>
        <label className="block">
          <span className="label">招待コード（友達に伝える）</span>
          <input name="inviteCode" className="input" defaultValue={s.inviteCode} />
        </label>
        <SubmitButton>保存</SubmitButton>
      </ActionForm>

      {games.map(({ game, fields, values }) => (
        <ActionForm key={game.id} action={saveGameSettingsAction.bind(null, game.id)} className="card space-y-3">
          <h2 className="h2">
            {game.emoji} {game.name} の報酬
          </h2>
          {fields.map((f) => (
            <label key={f.key} className="block">
              <span className="label">
                {f.label}
                {f.unit && `（${f.unit}）`}
              </span>
              <input name={f.key} className="input" inputMode="numeric" defaultValue={values[f.key]} />
            </label>
          ))}
          <SubmitButton>保存</SubmitButton>
        </ActionForm>
      ))}
    </div>
  );
}
