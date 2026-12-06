import { ComponentType, SelectMenuDefaultValueType, type APIRoleSelectComponent, type APISelectMenuDefaultValue } from 'discord-api-types/v10';
import type { JSONEncodable } from './shared.js';
import { assertSelectMenuConstraints } from '../types/validation.js';

export type ModalRoleSelectMenuBuilderData = { customId?: string; placeholder?: string; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean; defaultValues?: APISelectMenuDefaultValue<SelectMenuDefaultValueType.Role>[] };

export class ModalRoleSelectMenuBuilder implements JSONEncodable<APIRoleSelectComponent> {
  private readonly data: ModalRoleSelectMenuBuilderData;
  constructor(data: ModalRoleSelectMenuBuilderData = {}) { this.data = { ...data }; }
  setCustomId(customId: string): this { this.data.customId = customId; return this; }
  setPlaceholder(placeholder?: string): this { this.data.placeholder = placeholder; return this; }
  setMinValues(minValues?: number): this { this.data.minValues = minValues; return this; }
  setMaxValues(maxValues?: number): this { this.data.maxValues = maxValues; return this; }
  /**
   * @deprecated Discord does not accept `disabled` on modal select menus; the
   * value is ignored during serialisation.
   */
  setDisabled(disabled: boolean): this { this.data.disabled = disabled; return this; }
  setRequired(required: boolean): this { this.data.required = required; return this; }
  setDefaultValues(defaultValues: Iterable<APISelectMenuDefaultValue<SelectMenuDefaultValueType.Role>>): this {
    this.data.defaultValues = Array.from(defaultValues, (v) => ({ ...v, type: SelectMenuDefaultValueType.Role }));
    return this;
  }
  toJSON(): APIRoleSelectComponent {
    const customId = assertSelectMenuConstraints('ModalRoleSelectMenuBuilder', this.data);
    return { type: ComponentType.RoleSelect, custom_id: customId, placeholder: this.data.placeholder, min_values: this.data.minValues, max_values: this.data.maxValues, required: this.data.required, default_values: this.data.defaultValues };
  }
}
