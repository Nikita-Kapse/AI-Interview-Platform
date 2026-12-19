const mongoose = require('mongoose');
const { generateReport } = require('./src/controllers/reportController');
require('dotenv').config();

async function testReport() {
    await mongoose.connect(process.env.MONGO_URI);
    
    // get a random completed interview that has no report, or just any interview
    const Interview = require('./src/models/Interview');
    const interview = await Interview.findOne({});
    
    if (interview) {
        console.log("Found interview:", interview._id);
        const report = await generateReport(interview._id);
        console.log("Report generated:", report);
    } else {
        console.log("No interview found");
    }
    process.exit(0);
}

testReport().catch(err => {
    console.error(err);
    process.exit(1);
});
