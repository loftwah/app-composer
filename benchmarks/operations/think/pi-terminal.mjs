// Temporary child of the local trial. No stored grant, public socket or shell.
const commands = JSON.parse(process.argv[2]);
const replies = await Promise.all(
  commands.map(
    (message, index) =>
      new Promise((resolve) => {
        function receive(result) {
          if (result.index !== index) return;
          process.off("message", receive);
          resolve(result.reply);
        }
        process.on("message", receive);
        process.send({ index, message });
      }),
  ),
);
console.log(JSON.stringify(replies));
process.disconnect();
