// Spec §5.10: messaging components exported by Agent A for the Inbox, campaigns, templates and automations.
export { MessageBubble, type BubbleMessage, type MessageBubbleProps } from "./message-bubble"
export { PhonePreview, PhonePreviewSkeleton, type PhonePreviewProps, WHATSAPP_BODY_LIMIT } from "./phone-preview"
export { DeliveryState, type DeliveryStateProps } from "./delivery-state"
export { ChannelPicker, type ChannelOption, type ChannelPickerProps } from "./channel-picker"
export { ChannelGlyph } from "./channel-icon"
export {
    CHANNEL_LABELS, DELIVERY_LABELS, FAILURE_REASON_LABELS, RETRYABLE_REASONS,
    type ChannelType, type FailureReason, type MessageStatus,
} from "./labels"
