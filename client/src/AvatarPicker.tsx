import type { ReactNode } from "react";
import { ACCESSORIES, AVATARS, type AccessoryId, type AvatarId } from "@card-guess/shared";
import { Avatar } from "./Avatar";
import { rememberAccessory, rememberAvatar } from "./savedAvatar";

export function AvatarPicker({ value, onChange }: { value: AvatarId; onChange: (id: AvatarId) => void }) {
  return (
    <Picker
      name="avatar"
      title="Pick your character"
      options={AVATARS}
      value={value}
      onPick={(id) => {
        rememberAvatar(id);
        onChange(id);
      }}
      draw={(id) => <Avatar id={id} size={52} />}
    />
  );
}

// Each choice is shown on the character you picked, so you see how it looks.
export function AccessoryPicker({
  avatar,
  value,
  onChange,
}: {
  avatar: AvatarId;
  value: AccessoryId;
  onChange: (id: AccessoryId) => void;
}) {
  return (
    <Picker
      name="accessory"
      title="Dress it up"
      options={ACCESSORIES}
      value={value}
      onPick={(id) => {
        rememberAccessory(id);
        onChange(id);
      }}
      draw={(id) => <Avatar id={avatar} accessory={id} size={40} />}
    />
  );
}

// Radio buttons underneath, so arrow keys and screen readers work for free.
function Picker<T extends string>({
  name,
  title,
  options,
  value,
  onPick,
  draw,
}: {
  name: string;
  title: string;
  options: readonly T[];
  value: T;
  onPick: (id: T) => void;
  draw: (id: T) => ReactNode;
}) {
  return (
    <fieldset className={`picker ${name}-picker`}>
      <legend>{title}</legend>
      {options.map((id) => (
        <label key={id} className={id === value ? "picked" : ""} title={id}>
          <input type="radio" name={name} aria-label={id} checked={id === value} onChange={() => onPick(id)} />
          {draw(id)}
        </label>
      ))}
    </fieldset>
  );
}
