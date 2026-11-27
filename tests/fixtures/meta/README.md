# Meta WhatsApp Cloud API fixtures

Hand-written to the payload shapes in Meta's Cloud API documentation (webhooks for `messages` and
`message_template_status_update`, and the Graph API error format). They were **not** recorded from
live traffic. Replace or extend them with recorded payloads once a test number is connected (A4.2).
Phone numbers are fictional; `phone_number_id` 109000000000001 is the test channel in
`tests/whatsapp-integration.test.ts`.
