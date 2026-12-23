Component({
  properties: {
    accessibleLabel: { type: String, value: "" },
    actionFailed: { type: Boolean, value: false },
    actionFailedLabel: { type: String, value: "" },
    copyLabel: { type: String, value: "" },
    emergencyActions: { type: Array, value: [] },
    emergencyLabel: { type: String, value: "" },
    immediateLabel: { type: String, value: "" },
    message: { type: String, value: "" },
    productLimitLabel: { type: String, value: "" },
    supportActions: { type: Array, value: [] },
    supportLabel: { type: String, value: "" },
    title: { type: String, value: "" },
    trustedPersonLabel: { type: String, value: "" },
  },
  methods: {
    handleResource(event: WechatMiniprogram.CustomEvent) {
      const { ref, copy } = event.currentTarget.dataset;
      if (typeof ref === "string") {
        this.triggerEvent("resource", { ref, copy: copy === true });
      }
    },
  },
});
