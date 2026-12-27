
document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("print-membership");
    if (button) {
        button.addEventListener("click", () => window.print());
    }
});
