import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { projectTemplates } from './templates/project-templates';

const prisma = new PrismaClient();

const demoUsers = [
  {
    email: 'demo@latex.studio',
    username: 'demo',
    name: 'Demo Author',
    password: 'Demo1234!',
  },
  {
    email: 'alice@latex.studio',
    username: 'alice',
    name: 'Alice Cooper',
    password: 'Demo1234!',
  },
];

async function main() {
  const created = [];
  for (const user of demoUsers) {
    const passwordHash = await bcrypt.hash(user.password, 12);
    const record = await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        email: user.email,
        username: user.username,
        name: user.name,
        passwordHash,
        emailVerified: true,
      },
    });
    created.push(record);
  }

  const existing = await prisma.project.findFirst({ where: { name: 'Wave Optics Report' } });
  if (existing) {
    console.log('Seed data already present');
    return;
  }

  const [demo, alice] = created;
  const template = projectTemplates.article;

  const project = await prisma.project.create({
    data: {
      name: 'Wave Optics Report',
      description: 'Laboratory report on interference and diffraction of light.',
      color: '#10b981',
      tags: ['physics', 'coursework'],
      ownerId: demo.id,
      mainFilePath: 'main.tex',
      members: {
        create: [
          { userId: demo.id, role: 'OWNER', favorite: true },
          { userId: alice.id, role: 'EDITOR' },
        ],
      },
    },
  });

  for (const file of template.files) {
    await prisma.file.create({
      data: {
        projectId: project.id,
        name: file.path,
        type: 'FILE',
        content: file.content,
        size: Buffer.byteLength(file.content, 'utf8'),
        createdById: demo.id,
      },
    });
  }

  await prisma.notification.create({
    data: {
      userId: demo.id,
      actorId: alice.id,
      type: 'PROJECT_INVITE',
      title: 'Alice Cooper joined your project',
      body: 'Wave Optics Report',
      link: `/projects/${project.id}`,
      readAt: new Date(),
    },
  });

  console.log('Seeded demo users: demo@latex.studio / Demo1234!, alice@latex.studio / Demo1234!');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
