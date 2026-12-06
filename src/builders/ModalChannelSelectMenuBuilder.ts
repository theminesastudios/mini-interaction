import { ChannelType, ComponentType, SelectMenuDefaultValueType, type APIChannelSelectComponent, type APISelectMenuDefaultValue } from 'discord-api-types/v10';
import type { JSONEncodable } from './shared.js';
import { assertSelectMenuConstraints } from '../types/validation.js';

export type ModalChannelSelectMenuBuilderData = {
  customId?: string; placeholder?: string; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean; channelTypes?: ChannelType[];
  defaultValues?: APISelectMenuDefaultValue<SelectMenuDefaultValueType.Channel>[];
};

export class ModalChannelSelectMenuBuilder implements JSONEncodable<APIChannelSelectComponent> {
  private readonly data: ModalChannelSelectMenuBuilderData;
  constructor(data: ModalChannelSelectMenuBuilderData = {}) { this.data = { ...data }; }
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
  setChannelTypes(channelTypes: ChannelType[]): this { this.data.channelTypes = [...channelTypes]; return this; }
  setDefaultValues(defaultValues: Iterable<APISelectMenuDefaultValue<SelectMenuDefaultValueType.Channel>>): this {
    this.data.defaultValues = Array.from(defaultValues, (v) => ({ ...v, type: SelectMenuDefaultValueType.Channel }));
    return this;
  }

  toJSON(): APIChannelSelectComponent {
    const customId = assertSelectMenuConstraints('ModalChannelSelectMenuBuilder', this.data);
    return { type: ComponentType.ChannelSelect, custom_id: customId, placeholder: this.data.placeholder, min_values: this.data.minValues, max_values: this.data.maxValues, required: this.data.required, channel_types: this.data.channelTypes, default_values: this.data.defaultValues };
  }
}
