import { IconEye, IconEyeClosed } from "@tabler/icons-react"

export { StackedInput as AuthField } from "@/components/ui/stacked-input"

export function PasswordToggle({
    visible,
    onToggle,
    label,
}: {
    visible: boolean
    onToggle: () => void
    label: string
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={visible}
            onClick={onToggle}
            className="cursor-pointer rounded text-muted-foreground
                       peer-placeholder-shown/stacked-input:invisible"
        >
            {visible ? <IconEyeClosed aria-hidden="true" className="size-5" /> : <IconEye aria-hidden="true" className="size-5" />}
        </button>
    )
}
