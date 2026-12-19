const { GoogleGenerativeAI } = require('@google/generative-ai');

async function test() {
  try {
    const genAI = new GoogleGenerativeAI("AIzaSyDxJIxE1l7QPyMO0j5HG1tdOASSKCOq0gI");
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const result = await model.generateContent("Hello!");
    console.log(result.response.text());
  } catch (err) {
    console.error("Error:", err.message);
  }
}
test();
