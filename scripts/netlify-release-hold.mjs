// Deliberately no environment-variable bypass. Releasing requires a reviewed,
// owner-authorized source change and reactivation of the stopped Netlify site.
console.log('Forge source integration only: production release remains held.');
// Netlify ignore uses 0 to skip a Git build. Hooks can bypass ignore, so the
// configured build command independently fails before installation or building.
process.exitCode = process.argv[2] === '--ignore' ? 0 : 1;
